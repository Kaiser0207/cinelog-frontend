const BASE = 'https://image.tmdb.org/t/p/';

// tmdb('/x.jpg', 342) -> 'https://image.tmdb.org/t/p/w342/x.jpg'. Posters come in
// w92 w154 w185 w342 w500 w780, backdrops in w300 w780 w1280; 'original' for both.
export function tmdb(path, width = 342) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const size = width === 'original' ? 'original' : `w${width}`;
  return `${BASE}${size}${path.startsWith('/') ? '' : '/'}${path}`;
}

const SIZED = /^(https?:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)(\/.+)$/i;

/**
 * The wide still of a title at about `width`: the cover picked in the editor when there
 * is one (`cover_url`), otherwise the catalogue's backdrop. A picked cover that is a
 * catalogue image is re-sized to `width`; one from elsewhere (an upload) is used as it
 * is. Null when the title has neither.
 */
export function stillUrl(item, width = 780) {
  const cover = typeof item?.cover_url === 'string' ? item.cover_url.trim() : '';
  if (!cover) return tmdb(item?.backdrop_path, width);
  const sized = SIZED.exec(cover);
  return sized ? `${sized[1]}${width === 'original' ? 'original' : `w${width}`}${sized[2]}` : cover;
}

