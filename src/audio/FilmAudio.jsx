import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { apiSend } from '../api/client.js';
import { useLibrary } from '../api/library.jsx';
import { envelope, filmIdOfPath } from './schedule.js';

/**
 * A film's music: its 30-second preview, played three times over with the volume dipped
 * across each seam, then silence.
 *
 *   const { playing, muted, hasTrack, start, stop, toggleMute, prime } = useFilmAudio(reviewId, preview);
 *
 * - The clip is fetched as soon as the page knows its address, so the tap that starts
 *   it is answered with sound and not with a download.
 *
 * - start() must run inside the visitor's own tap handler, or the browser blocks it. A
 *   page that wants to start once its data has arrived calls prime() in the tap that led
 *   there; taps on in-site links to a film with music are primed here already.
 * - While the visitor has the music muted, start() does nothing: no download, no sound.
 * - The provider stops the music when the route leaves the film.
 *
 * Web Audio rather than an <audio> element, because an iPhone ignores `audio.volume` and
 * the fades need a real gain control. On an iPhone this also means the ring/silent
 * switch silences it, which suits music that starts by itself.
 */

const MUTE_KEY = 'cinerooms_muted';
const VOLUME = 0.7;
const MUTE_RAMP = 0.2;
const STOP_RAMP = 0.3;
const LEAD_IN = 0.05;
const RESUME_WAIT_MS = 500;
// A decoded clip is about 10 MB of samples; keep the current film and the one before it.
const CLIPS_KEPT = 2;

const FilmAudioContext = createContext(null);

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* storage disabled: the choice lasts for this visit only */
  }
}

function newAudioContext() {
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

// Safari can leave resume() pending for good when it was not asked from a tap.
function resumeSoon(ctx) {
  if (ctx.state === 'running') return Promise.resolve();
  return Promise.race([
    ctx.resume().catch(() => {}),
    new Promise((resolve) => { window.setTimeout(resolve, RESUME_WAIT_MS); }),
  ]);
}

// The files themselves, by address: fetched ahead of the tap, decoded only to be played.
const downloads = new Map();
const DOWNLOADS_KEPT = 3;

function download(url) {
  if (downloads.has(url)) return downloads.get(url);
  const pending = fetch(url).then((response) => {
    if (!response.ok) {
      const error = new Error(`preview ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.arrayBuffer();
  });
  downloads.set(url, pending);
  pending.catch(() => { downloads.delete(url); });
  while (downloads.size > DOWNLOADS_KEPT) downloads.delete(downloads.keys().next().value);
  return pending;
}

async function downloadClip(ctx, url) {
  const bytes = await download(url);
  // Decoding empties the buffer it is given, so it gets a copy and the file can be played again.
  // The callback form: older Safari has no promise-returning decodeAudioData.
  return new Promise((resolve, reject) => { ctx.decodeAudioData(bytes.slice(0), resolve, reject); });
}

function rampTo(param, value, now, seconds) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

function disconnect(voice) {
  voice.source.onended = null;
  try { voice.source.disconnect(); } catch { /* already gone */ }
  try { voice.shape.disconnect(); } catch { /* already gone */ }
  try { voice.out.disconnect(); } catch { /* already gone */ }
}

export function FilmAudioProvider({ children }) {
  const { pathname } = useLocation();
  const { byId } = useLibrary();

  // The visitor's choice is remembered across visits.
  const [muted, setMuted] = useState(readMuted);
  const [playingId, setPlayingId] = useState(null);

  // Read by handlers that run in the same tick as a change, before React re-renders.
  const mutedRef = useRef(muted);
  const playingRef = useRef(null);
  const ctxRef = useRef(null);
  const voiceRef = useRef(null);
  // Bumped whenever what should be playing changes; late answers from an older one are dropped.
  const sessionRef = useRef(0);
  const clipsRef = useRef(new Map());
  // Preview links the server has replaced during this visit, by review id.
  const freshRef = useRef(new Map());
  const tappedRef = useRef(false);
  const byIdRef = useRef(byId);
  useEffect(() => { byIdRef.current = byId; }, [byId]);

  const setPlaying = useCallback((id) => {
    playingRef.current = id;
    setPlayingId(id);
  }, []);

  /** Make the audio context exist and run. Only does anything once the visitor has tapped. */
  const prime = useCallback(() => {
    const active = navigator.userActivation ? navigator.userActivation.hasBeenActive : tappedRef.current;
    if (!active) return null;
    if (!ctxRef.current || ctxRef.current.state === 'closed') ctxRef.current = newAudioContext();
    const ctx = ctxRef.current;
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }, []);

  const clip = useCallback((ctx, url) => {
    const clips = clipsRef.current;
    if (clips.has(url)) return clips.get(url);
    const pending = downloadClip(ctx, url);
    clips.set(url, pending);
    pending.catch(() => { clips.delete(url); });
    while (clips.size > CLIPS_KEPT) clips.delete(clips.keys().next().value);
    return pending;
  }, []);

  /** The play-through ended, or never got going. */
  const finish = useCallback((session) => {
    if (session !== sessionRef.current) return;
    if (voiceRef.current) {
      disconnect(voiceRef.current);
      voiceRef.current = null;
    }
    setPlaying(null);
  }, [setPlaying]);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    const voice = voiceRef.current;
    const ctx = ctxRef.current;
    voiceRef.current = null;
    if (voice && ctx) {
      const now = ctx.currentTime;
      rampTo(voice.out.gain, 0, now, STOP_RAMP);
      voice.source.onended = () => disconnect(voice);
      try { voice.source.stop(now + STOP_RAMP + 0.02); } catch { disconnect(voice); }
    }
    if (playingRef.current != null) setPlaying(null);
  }, [setPlaying]);

  const play = useCallback((ctx, session, buffer) => {
    const { total, points } = envelope(buffer.duration);
    if (!total) {
      finish(session);
      return;
    }
    const source = ctx.createBufferSource();
    const shape = ctx.createGain();
    const out = ctx.createGain();
    const begin = ctx.currentTime + LEAD_IN;

    source.buffer = buffer;
    source.loop = true;
    shape.gain.setValueAtTime(0, ctx.currentTime);
    for (const point of points) {
      if (point.ramp) shape.gain.linearRampToValueAtTime(point.value, begin + point.at);
      else shape.gain.setValueAtTime(point.value, begin + point.at);
    }
    out.gain.setValueAtTime(mutedRef.current ? 0 : VOLUME, ctx.currentTime);
    source.connect(shape);
    shape.connect(out);
    out.connect(ctx.destination);

    source.onended = () => finish(session);
    source.start(begin);
    source.stop(begin + total);
    voiceRef.current = { source, shape, out };
  }, [finish]);

  const run = useCallback(async (ctx, session, id, preview) => {
    const current = () => session === sessionRef.current;
    let buffer;
    try {
      buffer = await clip(ctx, freshRef.current.get(id) || preview.url);
    } catch (error) {
      if (!current()) return;
      // The store's links expire. Only a refusal from the store is worth asking about;
      // being offline or a file that will not decode is not.
      try {
        if (!error?.status) throw error;
        const answer = await apiSend('POST', `/api/reviews/${id}/preview/refresh`, undefined, { admin: false, invalidate: false });
        const url = answer?.preview?.url;
        if (!url || url === preview.url) throw error;
        freshRef.current.set(id, url);
        if (!current()) return;
        buffer = await clip(ctx, url);
      } catch {
        finish(session);
        return;
      }
    }
    if (!current()) return;
    await resumeSoon(ctx);
    if (!current()) return;
    if (ctx.state !== 'running' || document.hidden) {
      finish(session);
      return;
    }
    play(ctx, session, buffer);
  }, [clip, finish, play]);

  const start = useCallback((id, preview) => {
    if (id == null || !preview?.url || mutedRef.current) return;
    if (playingRef.current === id) return;
    const ctx = prime();
    if (!ctx) return;
    stop();
    const session = sessionRef.current;
    // Shown as playing straight away, so the tap is answered before the file arrives.
    setPlaying(id);
    run(ctx, session, id, preview);
  }, [prime, stop, setPlaying, run]);

  /** Fetch a film's clip ahead of the tap that will play it. Nothing is unlocked or decoded here. */
  const preload = useCallback((id, preview) => {
    if (id == null || !preview?.url || mutedRef.current) return;
    download(freshRef.current.get(id) || preview.url).catch(() => {});
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    writeMuted(next);
    const voice = voiceRef.current;
    const ctx = ctxRef.current;
    if (voice && ctx) rampTo(voice.out.gain, next ? 0 : VOLUME, ctx.currentTime, MUTE_RAMP);
  }, []);

  // The music belongs to one film: the case and the review of it share it, anything else ends it.
  useEffect(() => {
    if (playingRef.current != null && filmIdOfPath(pathname) !== playingRef.current) stop();
  }, [pathname, stop]);

  useEffect(() => {
    // A tap on an in-site link to a film with music is the only chance to unlock sound
    // for the page it leads to, which cannot start anything until its data has arrived.
    const onClick = (event) => {
      tappedRef.current = true;
      if (mutedRef.current) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.origin !== window.location.origin) return;
      const id = filmIdOfPath(link.pathname);
      if (id != null && byIdRef.current.get(id)?.has_music) prime();
    };
    const onKey = () => { tappedRef.current = true; };
    // Out of sight, out of hearing: hold the play-through while the page is hidden.
    const onVisibility = () => {
      const ctx = ctxRef.current;
      if (!ctx || ctx.state === 'closed' || playingRef.current == null) return;
      if (document.hidden) {
        ctx.suspend().catch(() => {});
        return;
      }
      resumeSoon(ctx).then(() => {
        if (ctx.state !== 'running') stop();
      });
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [prime, stop]);

  useEffect(() => () => {
    sessionRef.current += 1;
    if (voiceRef.current) {
      try { voiceRef.current.source.stop(); } catch { /* never started */ }
      disconnect(voiceRef.current);
      voiceRef.current = null;
    }
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ muted, playingId, start, stop, toggleMute, prime, preload }),
    [muted, playingId, start, stop, toggleMute, prime, preload],
  );
  return <FilmAudioContext.Provider value={value}>{children}</FilmAudioContext.Provider>;
}

export function useFilmAudio(reviewId, preview) {
  const context = useContext(FilmAudioContext);
  if (!context) throw new Error('useFilmAudio must be used within a FilmAudioProvider');
  const { muted, playingId, start, stop, toggleMute, prime, preload } = context;
  const hasTrack = Boolean(preview?.url);
  useEffect(() => {
    if (hasTrack) preload(reviewId, preview);
  }, [hasTrack, preload, reviewId, preview]);
  return {
    playing: hasTrack && reviewId != null && playingId === reviewId,
    muted,
    hasTrack,
    start: useCallback(() => { if (hasTrack) start(reviewId, preview); }, [hasTrack, start, reviewId, preview]),
    stop,
    toggleMute,
    // Returns nothing: callers only need the side effect.
    prime: useCallback(() => { prime(); }, [prime]),
  };
}
