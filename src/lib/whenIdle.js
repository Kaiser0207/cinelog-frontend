/**
 * Run `run` once the browser has nothing else to do, or after `timeout` ms at the latest.
 * Where there is no idle callback (Safari), after half of `timeout`. Returns a cancel.
 */
export function whenIdle(run, timeout) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, timeout / 2);
  return () => window.clearTimeout(id);
}
