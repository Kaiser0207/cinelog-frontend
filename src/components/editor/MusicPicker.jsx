import { useEffect, useRef, useState } from 'react';
import { apiGet } from '../../api/client.js';
import { useLanguage } from '../../i18n/index.jsx';
import { cleanPreview, previewQuery, samePreview, suggestedClip } from './editModel.js';

const SEARCH_DELAY_MS = 400;

/** Songs matching what was typed. */
function useTrackSearch(query) {
  const [answer, setAnswer] = useState({ key: '', status: 'idle', results: [] });
  const key = query.trim().length >= 2 ? query.trim() : '';
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiGet('/api/spotify/search', { params: { query: key }, signal: controller.signal })
        .then((data) => {
          const list = Array.isArray(data) ? data : data?.tracks || data?.results || [];
          setAnswer({ key, status: 'ready', results: list.filter((track) => track?.track_id).slice(0, 8) });
        })
        .catch((error) => {
          if (error?.name !== 'AbortError') setAnswer({ key, status: 'error', results: [] });
        });
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);
  if (!key) return { status: 'idle', results: [] };
  return answer.key === key ? answer : { status: 'loading', results: [] };
}

/**
 * The 30-second clips on offer for a song name and an artist. With the song's whole name
 * and the review it is for, the server also says which clip is safely that song.
 */
function useCandidates(name, artist, song, reviewId) {
  const [answer, setAnswer] = useState({ key: '', status: 'idle', candidates: [], suggested: null });
  const asks = Boolean(song && reviewId);
  const key = name ? `${name}\n${artist}\n${asks ? song : ''}` : '';
  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const params = asks ? { name, artist, song, review_id: reviewId } : { name, artist };
    apiGet('/api/music/preview-search', { params, admin: true, signal: controller.signal })
      .then((data) => {
        const candidates = Array.isArray(data?.candidates) ? data.candidates.filter((item) => item?.url) : [];
        setAnswer({ key, status: 'ready', candidates, suggested: suggestedClip(candidates, data?.suggested) });
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setAnswer({ key, status: 'error', candidates: [], suggested: null });
      });
    return () => controller.abort();
  }, [key, name, artist, song, reviewId, asks]);
  if (!key) return { status: 'idle', candidates: [], suggested: null };
  return answer.key === key ? answer : { status: 'loading', candidates: [], suggested: null };
}

/** One clip at a time, started by a tap. */
function useAudition() {
  const element = useRef(null);
  const [playing, setPlaying] = useState('');
  const [failed, setFailed] = useState('');
  useEffect(() => () => {
    element.current?.pause();
  }, []);
  const start = (url) => {
    if (!element.current) {
      element.current = new Audio();
      element.current.addEventListener('ended', () => setPlaying(''));
    }
    element.current.src = url;
    return element.current.play();
  };
  const stop = () => {
    element.current?.pause();
    setPlaying('');
  };
  const toggle = (url) => {
    if (playing === url) {
      stop();
      return;
    }
    setFailed('');
    setPlaying(url);
    start(url).catch(() => {
      setPlaying((current) => (current === url ? '' : current));
      setFailed(url);
    });
  };
  return { playing, failed, toggle, stop };
}

const seconds = (ms) => (Number.isFinite(ms) && ms > 0 ? `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}` : '');

/**
 * The song for a review and the 30-second clip the site plays on arrival.
 *
 *   <MusicPicker reviewId={43} track={{ id, name, artist } | null} preview={preview | null} onTrack={…} onPreview={…} />
 *
 * The site plays the clip, not the song, so a song without a clip is silent. Choosing a
 * song drops the old clip; the new one is taken on its own only when the server finds one
 * that is safely that song (the same name, on an album that names the film) and is marked
 * as such so it gets listened to. Otherwise it is picked by ear, and until then a warning
 * says the film has no music.
 */
export default function MusicPicker({ reviewId, track, preview, onTrack, onPreview }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  // Other words for the clip search, when the song's own name finds the wrong versions.
  const [words, setWords] = useState('');
  const [typedWords, setTypedWords] = useState('');
  const search = useTrackSearch(query);
  const auto = previewQuery(track);
  const lookup = words ? { name: words, artist: '', song: '' } : { ...auto, song: track?.name || '' };
  const { status, candidates, suggested } = useCandidates(lookup.name, lookup.artist, lookup.song, reviewId);
  const audition = useAudition();
  // The song picked just now still owes its clip (its id), and the clip taken for it.
  const [owed, setOwed] = useState('');
  const [taken, setTaken] = useState(null);

  // Only a song picked in this visit: opening a film must not change what is stored.
  useEffect(() => {
    if (!owed || (status !== 'ready' && status !== 'error')) return;
    setOwed('');
    if (owed !== track?.id || preview || !suggested) return;
    const clip = cleanPreview(suggested);
    setTaken(clip);
    onPreview(clip);
  }, [owed, status, track?.id, preview, suggested, onPreview]);

  const pick = (found) => {
    audition.stop();
    onTrack({ id: found.track_id, name: found.name || '', artist: found.artist || '' });
    setOwed(found.track_id);
    setTaken(null);
    setQuery('');
    setWords('');
    setTypedWords('');
  };
  const remove = () => {
    audition.stop();
    onTrack(null);
    setOwed('');
    setTaken(null);
    setWords('');
    setTypedWords('');
  };
  const silent = Boolean(track) && !preview && !owed && (status === 'ready' || status === 'error');

  // The clip in use is always in the list, even when this search does not find it.
  const listed = preview && !candidates.some((item) => samePreview(item, preview)) ? [preview, ...candidates] : candidates;

  return (
    <div className="mp">
      {track ? (
        <div className="mp-track">
          <p>
            <b>{track.name}</b>
            {track.artist ? <span className="cr-mono">{track.artist}</span> : null}
          </p>
          <button type="button" className="ed-link" onClick={remove}>{t('edit.musicRemove')}</button>
        </div>
      ) : (
        <p className="ed-note">{t('edit.musicNone')}</p>
      )}

      <label className="mp-search">
        <span className="cr-mono">{t('edit.musicSearch')}</span>
        <input
          type="search"
          value={query}
          placeholder={t('edit.musicSearchPlaceholder')}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {search.status === 'loading' ? <p className="ed-note" role="status">{t('edit.musicSearching')}</p> : null}
      {search.status === 'error' ? <p className="ed-note" role="alert">{t('edit.musicSearchFailed')}</p> : null}
      {search.status === 'ready' && search.results.length === 0 ? <p className="ed-note" role="status">{t('edit.musicSearchEmpty')}</p> : null}
      {search.results.length > 0 ? (
        <ul className="mp-results">
          {search.results.map((found) => (
            <li key={found.track_id}>
              <button type="button" aria-label={t('edit.musicPick', { name: found.name })} onClick={() => pick(found)}>
                {found.album_art_url ? <img src={found.album_art_url} alt="" width="44" height="44" loading="lazy" /> : <span className="mp-art" aria-hidden="true" />}
                <span className="mp-text">
                  <b>{found.name}</b>
                  <span className="cr-mono">{found.artist}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {track || preview ? (
        <div className="mp-clips">
          <h3 className="cr-mono">{t('edit.previewTitle')}</h3>
          {silent
            ? <p className="mp-warn" role="status">{t(suggested ? 'edit.previewMissingSuggested' : 'edit.previewMissing')}</p>
            : <p className="ed-note">{t('edit.previewHint')}</p>}
          {status === 'loading' ? <p className="ed-note" role="status">{t('edit.previewLoading')}</p> : null}
          {status === 'error' ? <p className="ed-note" role="alert">{t('edit.previewFailed')}</p> : null}
          {status === 'ready' && listed.length === 0 ? <p className="ed-note" role="status">{t('edit.previewEmpty')}</p> : null}
          <ul className="mp-list">
            {listed.map((item) => {
              const chosen = samePreview(item, preview);
              const label = item.name || track?.name || '';
              const detail = [item.artist, item.album, seconds(item.duration_ms)].filter(Boolean).join('　');
              return (
                <li key={item.itunes_id || item.url} data-chosen={chosen ? '' : undefined}>
                  <button
                    type="button"
                    className="mp-play"
                    aria-label={audition.playing === item.url ? t('edit.previewStop') : t('edit.previewPlay', { name: label })}
                    aria-pressed={audition.playing === item.url}
                    onClick={() => audition.toggle(item.url)}
                  >
                    <span aria-hidden="true">{audition.playing === item.url ? '■' : '▶'}</span>
                  </button>
                  <button
                    type="button"
                    className="mp-use"
                    role="radio"
                    aria-checked={chosen}
                    aria-label={t('edit.previewUse', { name: [label, detail].filter(Boolean).join('，') })}
                    onClick={() => { setTaken(null); onPreview(cleanPreview(item)); }}
                  >
                    <b>{label}</b>
                    {detail ? <span className="cr-mono">{detail}</span> : null}
                    {chosen ? <span className="mp-tag cr-mono">{t(samePreview(item, taken) ? 'edit.previewAuto' : 'edit.previewCurrent')}</span> : null}
                    {!preview && samePreview(item, suggested) ? <span className="mp-tag cr-mono">{t('edit.previewSuggested')}</span> : null}
                    {audition.failed === item.url ? <span className="mp-fail">{t('edit.previewPlayFailed')}</span> : null}
                  </button>
                </li>
              );
            })}
            <li data-chosen={!preview ? '' : undefined}>
              <span className="mp-play mp-play-none" aria-hidden="true" />
              <button type="button" className="mp-use" role="radio" aria-checked={!preview} onClick={() => { audition.stop(); setTaken(null); onPreview(null); }}>
                <b>{t('edit.previewOff')}</b>
              </button>
            </li>
          </ul>
          <form
            className="mp-words"
            onSubmit={(event) => {
              event.preventDefault();
              setWords(typedWords.trim());
            }}
          >
            <label>
              <span className="cr-mono">{t('edit.previewQuery')}</span>
              <input type="search" value={typedWords} placeholder={auto.name} autoComplete="off" onChange={(event) => setTypedWords(event.target.value)} />
            </label>
            <button type="submit" className="ed-chip">{t('edit.previewQueryGo')}</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
