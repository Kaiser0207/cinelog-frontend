// The volume curve for one play-through: a 30-second preview repeated a few times, faded
// in at the start, dipped to silence across every seam (so the jump back to the first
// second is never heard), and faded out at the end. Pure numbers, no Web Audio here.

export const LOOPS = 3;
export const FADE_IN = 0.8;
export const SEAM = 1.4;
export const FADE_OUT = 2.4;

/** Which film a path belongs to, or null. The music stops when this changes. */
export function filmIdOfPath(pathname) {
  const match = /^\/(?:case|review)\/(\d+)(?:\/|$)/.exec(pathname || '');
  return match ? Number(match[1]) : null;
}

/**
 * @param {number} duration  length of the clip in seconds
 * @returns {{ total: number, points: Array<{ at: number, value: number, ramp: boolean }> }}
 *   `at` is seconds from the start; `ramp` means "arrive here in a straight line from the
 *   previous point", otherwise the value is simply set.
 */
export function envelope(duration, { loops = LOOPS, fadeIn = FADE_IN, seam = SEAM, fadeOut = FADE_OUT } = {}) {
  const length = Number(duration);
  const count = Math.max(1, Math.floor(loops));
  if (!Number.isFinite(length) || length <= 0) return { total: 0, points: [] };

  // A clip shorter than its own fades would have them overlap: scale them down so each
  // repeat still spends at least half its length at full volume.
  const budget = length / 4;
  const inTime = Math.min(fadeIn, budget);
  const seamTime = Math.min(seam, budget);
  const outTime = Math.min(fadeOut, budget);
  const total = length * count;

  const points = [
    { at: 0, value: 0, ramp: false },
    { at: inTime, value: 1, ramp: true },
  ];
  for (let index = 1; index < count; index += 1) {
    const edge = length * index;
    points.push({ at: edge - seamTime, value: 1, ramp: false });
    points.push({ at: edge, value: 0, ramp: true });
    points.push({ at: edge + seamTime, value: 1, ramp: true });
  }
  points.push({ at: total - outTime, value: 1, ramp: false });
  points.push({ at: total, value: 0, ramp: true });
  return { total, points };
}
