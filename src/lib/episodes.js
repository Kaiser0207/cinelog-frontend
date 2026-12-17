// Which episodes of a series were watched on a day, as words. A series in the library
// carries `episodes`: [{ date, season, from, to }], one entry per day, per season, per
// unbroken run; season 0 is the specials. Films have no such key.

const isCount = (value) => Number.isInteger(value) && value >= 0;

// A usable entry, with the run the right way round; null for anything malformed.
function clean(entry) {
  if (!entry || !isCount(entry.season)) return null;
  const from = Number.isInteger(entry.from) ? entry.from : entry.to;
  const to = Number.isInteger(entry.to) ? entry.to : entry.from;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) return null;
  return { season: entry.season, from: Math.min(from, to), to: Math.max(from, to) };
}

/**
 * The entries of one day: [{ season, from, to }], specials last, otherwise by season
 * and then by episode. Empty for a film, for a day that has no episode numbers, and
 * for anything that is not a 'YYYY-MM-DD' date.
 */
export function episodesOn(item, date) {
  const day = (date || '').slice(0, 10);
  if (!day || !Array.isArray(item?.episodes)) return [];
  return item.episodes
    .filter((entry) => (entry?.date || '').slice(0, 10) === day)
    .map(clean)
    .filter(Boolean)
    .sort((a, b) => {
      if (a.season !== b.season) {
        if (a.season === 0) return 1;
        if (b.season === 0) return -1;
        return a.season - b.season;
      }
      return a.from - b.from;
    });
}

/**
 * What was watched of one season in one month ('YYYY-MM'), with runs that touch or
 * overlap joined: episodes 1–4 one evening and 5–9 another are [{ season, from: 1, to: 9 }].
 */
export function episodesInMonth(item, ym, season) {
  if (!ym || !Array.isArray(item?.episodes)) return [];
  const runs = item.episodes
    .filter((entry) => (entry?.date || '').slice(0, 7) === ym && entry.season === season)
    .map(clean)
    .filter(Boolean)
    .sort((a, b) => a.from - b.from);
  const joined = [];
  for (const run of runs) {
    const previous = joined[joined.length - 1];
    if (previous && run.from <= previous.to + 1) previous.to = Math.max(previous.to, run.to);
    else joined.push({ ...run });
  }
  return joined;
}

// One entry: '第 1 季 5–9 集' / '第 1 季 第 10 集' / '特別篇 第 1 集'; 'S1 E5–9' / 'S1 E10' / 'Specials E1'.
export function formatEpisodeRun(entry, lang = 'zh') {
  const run = clean(entry);
  if (!run) return '';
  const single = run.from === run.to;
  if (lang === 'en') {
    const season = run.season === 0 ? 'Specials' : `S${run.season}`;
    return `${season} E${single ? run.from : `${run.from}–${run.to}`}`;
  }
  const season = run.season === 0 ? '特別篇' : `第 ${run.season} 季`;
  return `${season} ${single ? `第 ${run.from} 集` : `${run.from}–${run.to} 集`}`;
}

// Several entries on one line: joined with '、' in Chinese and ', ' in English.
export function formatEpisodes(entries, lang = 'zh') {
  return (entries || []).map((entry) => formatEpisodeRun(entry, lang)).filter(Boolean).join(lang === 'en' ? ', ' : '、');
}

// What was watched of `item` on `date`, ready to print; '' when there is nothing to say.
export function episodeLine(item, date, lang = 'zh') {
  return formatEpisodes(episodesOn(item, date), lang);
}

/**
 * The furthest point reached in a series: the highest season with anything logged and
 * its highest episode, as { season, episode }. Specials do not count; null when nothing does.
 */
export function lastEpisode(episodes) {
  let last = null;
  for (const run of episodes || []) {
    if (!run || run.season === 0) continue;
    if (!last || run.season > last.season || (run.season === last.season && run.to > last.episode)) {
      last = { season: run.season, episode: run.to };
    }
  }
  return last;
}
