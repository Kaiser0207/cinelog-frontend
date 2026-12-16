const BASE = 'https://image.tmdb.org/t/p/';

// tmdb('/x.jpg', 342) -> 'https://image.tmdb.org/t/p/w342/x.jpg'. Posters come in
// w92 w154 w185 w342 w500 w780, backdrops in w300 w780 w1280; 'original' for both.
export function tmdb(path, width = 342) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const size = width === 'original' ? 'original' : `w${width}`;
  return `${BASE}${size}${path.startsWith('/') ? '' : '/'}${path}`;
}
