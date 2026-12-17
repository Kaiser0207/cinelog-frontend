import { useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { chipCount, tapEpisode, typedRange } from './addModel.js';
import './episodePicker.css';

/**
 * Which episodes were watched: a season, then a run of episodes.
 *
 *   <EpisodePicker seasons={list} season={1} onSeason={…} range={{ from: 5, to: 9 }} onRange={…} watched={set} />
 *
 * With a known episode count the episodes are chips: tap one, then another to stretch
 * the pick into a run. Episodes logged on earlier days are marked. Without a count
 * (the catalogue could not be reached, or lists none) or with a season too long for
 * chips, the numbers are typed instead,
 * and "type it myself" switches to that by hand when the catalogue is out of date.
 * `range` is { from, to } or null; `onRange(null)` means nothing usable is picked.
 * `onSeason(number, keepRange)`: a typed season keeps the typed episodes, a tapped one starts over.
 */
export default function EpisodePicker({ seasons, season, onSeason, range, onRange, watched }) {
  const { t } = useLanguage();
  // The way out when the catalogue is behind (an episode or a season it does not list yet).
  const [typing, setTyping] = useState(false);
  const current = seasons.find((entry) => entry.season_number === season);
  const count = chipCount(current?.episode_count, typing);
  // A season too long for chips is typed anyway, so there is nothing to switch to.
  const canSwitch = seasons.length > 0 && (typing || count > 0);
  const seasonName = (number) => (number === 0 ? t('add.specials') : t('add.seasonN', { n: number }));
  const picked = range ? range.to - range.from + 1 : 0;

  return (
    <div className="ep">
      {seasons.length > 1 && !typing ? (
        <div className="ep-seasons" role="radiogroup" aria-label={t('add.seasonLabel')}>
          {seasons.map((entry) => (
            <button
              key={entry.season_number}
              type="button"
              role="radio"
              aria-checked={entry.season_number === season}
              onClick={() => onSeason(entry.season_number)}
            >
              {seasonName(entry.season_number)}
            </button>
          ))}
        </div>
      ) : null}

      {count > 0 ? (
        <div className="ep-grid" role="group" aria-label={t('add.episodeLabel')}>
          {Array.from({ length: count }, (_, index) => index + 1).map((number) => (
            <button
              key={number}
              type="button"
              aria-pressed={Boolean(range && number >= range.from && number <= range.to)}
              aria-label={t(watched.has(number) ? 'add.episodeSeen' : 'add.episodeN', { n: number })}
              data-seen={watched.has(number) ? '' : undefined}
              onClick={() => onRange(tapEpisode(range, number))}
            >
              {number}
            </button>
          ))}
        </div>
      ) : (
        <TypedEpisodes seasons={typing ? [] : seasons} season={season} onSeason={onSeason} range={range} onRange={onRange} />
      )}

      <p className="ep-sum" role="status">
        {range
          ? t(picked > 1 ? 'add.pickedRun' : 'add.pickedOne', { season: seasonName(season), from: range.from, to: range.to, n: picked })
          : t(count > 0 ? 'add.pickHint' : 'add.typeHint')}
      </p>
      {canSwitch ? (
        <button type="button" className="ep-switch" onClick={() => setTyping((on) => !on)}>
          {t(typing ? 'add.backToChips' : 'add.typeInstead')}
        </button>
      ) : null}
    </div>
  );
}

/** The fallback when there are no chips to tap: season (if unknown), first and last episode as numbers. */
function TypedEpisodes({ seasons, season, onSeason, range, onRange }) {
  const { t } = useLanguage();
  const [from, setFrom] = useState(range ? String(range.from) : '');
  const [to, setTo] = useState(range && range.to !== range.from ? String(range.to) : '');
  const change = (nextFrom, nextTo) => {
    setFrom(nextFrom);
    setTo(nextTo);
    onRange(typedRange(nextFrom, nextTo));
  };
  return (
    <div className="ep-typed">
      {seasons.length === 0 ? (
        <label>
          <span className="cr-mono">{t('add.seasonLabel')}</span>
          <input type="number" inputMode="numeric" min="0" max="200" value={season} onChange={(event) => onSeason(Math.max(0, Math.min(200, Math.trunc(Number(event.target.value)) || 0)), true)} />
        </label>
      ) : null}
      <label>
        <span className="cr-mono">{t('add.episodeFrom')}</span>
        <input type="number" inputMode="numeric" min="1" max="5000" value={from} onChange={(event) => change(event.target.value, to)} />
      </label>
      <label>
        <span className="cr-mono">{t('add.episodeTo')}</span>
        <input type="number" inputMode="numeric" min="1" max="5000" value={to} placeholder={from} onChange={(event) => change(from, event.target.value)} />
      </label>
    </div>
  );
}
