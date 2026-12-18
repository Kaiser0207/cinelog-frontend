/**
 * From 600px up the site is a phone-width column in the middle of the window; this
 * paints what shows either side of it: one soft gradient across the whole window.
 * Hidden on phones.
 */
export default function DesktopFrame() {
  return <div className="cr-frame" aria-hidden="true" />;
}
