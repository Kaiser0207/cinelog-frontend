// A film without a score shows no sticker at all, so "no score" is null, never '0.0'.
export function formatScore(n) {
  if (n == null || n === '') return null;
  const value = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(value) ? value.toFixed(1) : null;
}
