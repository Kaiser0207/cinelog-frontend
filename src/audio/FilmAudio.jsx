import { createContext, useCallback, useContext, useMemo, useState } from 'react';

/**
 * The music interface, with a silent implementation behind it. Pages can already call
 * it; the real player (30-second preview, three loops, Web Audio fades) replaces the
 * inside of this file without changing what the hook returns.
 *
 *   const { playing, muted, hasTrack, start, stop, toggleMute } = useFilmAudio(reviewId, preview);
 *
 * start() must be called inside the visitor's own tap handler, or the browser blocks
 * playback. The provider is the one that stops the music when the route leaves the film.
 */

const MUTE_KEY = 'cinerooms_muted';
const FilmAudioContext = createContext(null);

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function FilmAudioProvider({ children }) {
  // The visitor's choice is remembered across visits.
  const [muted, setMuted] = useState(readMuted);
  // Which review is playing; always null until the real player lands.
  const [playingId] = useState(null);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MUTE_KEY, next ? '1' : '0');
      } catch {
        /* storage disabled: the choice lasts for this visit only */
      }
      return next;
    });
  }, []);

  const start = useCallback(() => {}, []);
  const stop = useCallback(() => {}, []);

  const value = useMemo(() => ({ muted, playingId, start, stop, toggleMute }), [muted, playingId, start, stop, toggleMute]);
  return <FilmAudioContext.Provider value={value}>{children}</FilmAudioContext.Provider>;
}

export function useFilmAudio(reviewId, preview) {
  const context = useContext(FilmAudioContext);
  if (!context) throw new Error('useFilmAudio must be used within a FilmAudioProvider');
  const { muted, playingId, start, stop, toggleMute } = context;
  const hasTrack = Boolean(preview?.url);
  return {
    playing: hasTrack && reviewId != null && playingId === reviewId,
    muted,
    hasTrack,
    start: useCallback(() => { if (hasTrack) start(reviewId, preview); }, [hasTrack, start, reviewId, preview]),
    stop,
    toggleMute,
  };
}
