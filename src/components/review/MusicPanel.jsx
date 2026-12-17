import { useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { hasCjk } from '../../lib/titles.js';
import { BarsIcon, NoteIcon, OutIcon } from './icons.jsx';

/**
 * The music block: the disc, the track, the preview button, the Apple Music link, and
 * the Spotify player for the whole song. The player is only fetched when asked for;
 * opening it ends the preview so the two never play over each other.
 *
 *   <MusicPanel track={trackInfo(detail)} audio={useFilmAudio(…)} art={posterUrl} onToggle={toggleMusic} />
 */
export default function MusicPanel({ track, audio, art, onToggle }) {
  const { t } = useLanguage();
  const [spotify, setSpotify] = useState(false);
  const sounding = audio.playing && !audio.muted;
  // The preview was started again, from here or from the button at the top: the player gives way.
  if (spotify && sounding) setSpotify(false);
  if (!track) return null;
  const action = !audio.playing ? t('review.playPreview') : audio.muted ? t('review.musicUnmute') : t('review.musicMute');

  const toggleSpotify = () => {
    if (!spotify) audio.stop();
    setSpotify((open) => !open);
  };

  return (
    <section className="rv-music" aria-label={t('review.music')}>
      <div className="rv-disc" aria-hidden="true">
        <i style={art ? { backgroundImage: `url("${art}")` } : undefined} />
      </div>
      <div className="rv-music-body">
        <p className="cr-mono">{t('review.music')}</p>
        {track.name ? <h2 className="rv-track" lang={hasCjk(track.name) ? undefined : 'en'}>{track.name}</h2> : null}
        {track.artist ? <p className="rv-artist cr-mono">{track.artist}</p> : null}
        <div className="rv-music-actions">
          {track.preview ? (
            <button type="button" className="cr-pill rv-play" aria-pressed={sounding} onClick={onToggle}>
              {sounding ? <BarsIcon /> : <NoteIcon />}
              {action}
            </button>
          ) : null}
          {track.appleUrl ? (
            <a className="rv-link cr-mono" href={track.appleUrl} target="_blank" rel="noopener noreferrer" aria-label={t('review.appleMusicLabel')}>
              {t('review.appleMusic')}<OutIcon />
            </a>
          ) : null}
        </div>
      </div>
      {track.spotifyId ? (
        <div className="rv-spotify">
          <button type="button" className="rv-link cr-mono" aria-expanded={spotify} onClick={toggleSpotify}>
            {spotify ? t('review.spotifyClose') : t('review.spotifyOpen')}
          </button>
          {spotify ? (
            <iframe
              src={`https://open.spotify.com/embed/track/${track.spotifyId}?theme=0`}
              title={t('review.spotifyTitle', { name: track.name })}
              width="100%"
              height="80"
              allow="encrypted-media; clipboard-write"
              loading="lazy"
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
