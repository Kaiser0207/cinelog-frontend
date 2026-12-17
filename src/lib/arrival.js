// How the page now on screen was reached: by a link or a button inside the site, or by
// the browser's own history (back, forward, a reload, an address typed in).
//
// The shell says so each time it hands a new page over (PageTransition, which sees the
// router's real navigation type), and a page asks while it is being mounted. Timing a
// "back" by the clock is not good enough: a tap soon after going back is still a tap.

let byHistory = true;

/** Called by the shell as it swaps pages. `type` is the router's 'PUSH' | 'REPLACE' | 'POP'. */
export function noteArrival(type) {
  byHistory = type === 'POP';
}

/** True while a page reached by back, forward or a fresh load is being mounted. */
export function arrivedByHistory() {
  return byHistory;
}
