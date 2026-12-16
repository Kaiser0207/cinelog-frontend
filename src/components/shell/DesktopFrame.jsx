/**
 * From 600px up the site is a phone-width column in the middle of the window; this
 * paints the two blocks of colour either side of it. Pink left, cobalt right, unless a
 * page re-points --frame-left / --frame-right on <html>. Hidden on phones.
 */
export default function DesktopFrame() {
  return (
    <div className="cr-frame" aria-hidden="true">
      <span className="cr-frame-left" />
      <span className="cr-frame-right" />
    </div>
  );
}
