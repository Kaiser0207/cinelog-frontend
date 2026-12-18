// Whether the owner's frame meter (lib/perfMeter.js) is switched on. Kept apart from the
// meter so that asking costs a visitor a few lines, not the meter itself.

export const PERF_KEY = 'cinerooms_perf';

/** ?perf=1 switches it on for this browser, ?perf=0 off; otherwise as it was left. */
export function perfWanted(search, storage) {
  try {
    const asked = new URLSearchParams(search || '').get('perf');
    if (asked === '1') storage?.setItem(PERF_KEY, '1');
    if (asked === '0') storage?.removeItem(PERF_KEY);
    return storage?.getItem(PERF_KEY) === '1';
  } catch {
    return false;
  }
}
