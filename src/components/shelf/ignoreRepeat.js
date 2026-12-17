/**
 * onClick for a router <Link>. A page that is fading out is still on screen for a
 * moment, and its links are still rendered against the old address, so a second quick
 * tap would push the same page onto the history twice. This drops a tap whose target
 * is already the address in the bar.
 */
export function ignoreRepeat(event) {
  const link = event.currentTarget;
  if (link.pathname === window.location.pathname && link.search === window.location.search) {
    event.preventDefault();
  }
}
