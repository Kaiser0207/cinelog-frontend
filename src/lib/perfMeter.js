// An on-screen meter of how smoothly pages change, for the owner's own phone. It is not
// part of the site: nothing loads it unless it was switched on (?perf=1, or the switch
// on the data page), and it sends nothing anywhere. It exists because a hitch on a real
// phone does not show up on a desk: the numbers have to come from the device.

const WINDOW_MS = 800;
const KEPT = 8;

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

/**
 * What the frames after a tap say. `frames` are the times the screen was redrawn, `tap`
 * when the tap landed, `interval` the screen's own rhythm (8.3ms at 120Hz, 16.7 at 60).
 *   count    frames drawn in the window
 *   worst    the longest wait between two frames, and `worstAt` how long after the tap it began
 *   dropped  waits long enough to have skipped at least one frame
 */
export function frameSummary(frames, tap, interval) {
  const inWindow = (frames || []).filter((time) => time >= tap && time <= tap + WINDOW_MS);
  let worst = 0;
  let worstAt = 0;
  let dropped = 0;
  let before = tap;
  for (const time of inWindow) {
    const wait = time - before;
    if (wait > worst) {
      worst = wait;
      worstAt = before - tap;
    }
    if (interval > 0 && wait > interval * 1.8) dropped += 1;
    before = time;
  }
  return { count: inWindow.length, worst: Math.round(worst), worstAt: Math.round(worstAt), dropped };
}

const pageName = (path) => (path.length > 14 ? `${path.slice(0, 13)}…` : path);

let running = null;

/** Take the meter off the screen again. */
export function stopPerfMeter() {
  running?.();
  running = null;
}

export function startPerfMeter() {
  if (running) return;
  let stopped = false;
  const frames = [];
  const rows = [];
  let interval = 0;
  let pending = null; // { tap, from, shown }

  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = [
    'position:fixed', 'z-index:2147483000', 'left:8px', 'right:8px', 'bottom:calc(92px + env(safe-area-inset-bottom, 0px))',
    'max-width:420px', 'margin:0 auto', 'padding:6px 8px', 'border-radius:8px', 'border:1px solid rgba(246,245,241,.35)', 'background:rgba(13,13,13,.9)', 'color:#f6f5f1',
    'font:11px/1.5 ui-monospace,Menlo,monospace', 'white-space:pre', 'overflow:hidden', '-webkit-user-select:text', 'user-select:text',
  ].join(';');
  const draw = () => {
    const rate = interval ? `每格 ${interval.toFixed(1)}ms（${Math.round(1000 / interval)}Hz）` : '量測中…';
    const head = `流暢度  ${rate}  點這裡清空`;
    const lines = rows.map((row) => `${row.label}  出現 ${row.shown}  最長 ${row.worst}@${row.worstAt}  掉 ${row.dropped}/${row.count}`);
    box.textContent = [head, ...(lines.length ? lines : ['換幾次頁，數字會出現在這裡'])].join('\n');
  };
  box.addEventListener('click', (event) => {
    event.stopPropagation();
    rows.length = 0;
    draw();
  });
  document.body.append(box);
  draw();

  // The tap is counted from the click: that is the first moment the site could answer.
  const onClick = (event) => {
    if (box.contains(event.target)) return;
    pending = { tap: performance.now(), from: window.location.pathname, shown: null, done: false };
  };
  document.addEventListener('click', onClick, true);
  running = () => {
    stopped = true;
    document.removeEventListener('click', onClick, true);
    box.remove();
  };

  const tick = (now) => {
    if (stopped) return;
    frames.push(now);
    if (frames.length > 400) frames.splice(0, frames.length - 400);
    if (!interval && frames.length > 60) {
      interval = median(frames.slice(-60).map((time, index, list) => (index ? time - list[index - 1] : 0)).slice(1));
      draw();
    }
    if (pending && !pending.done) {
      const moved = window.location.pathname !== pending.from;
      if (moved && pending.shown === null && document.querySelector('.cr-page[data-in]')) pending.shown = Math.round(now - pending.tap);
      if (now - pending.tap > WINDOW_MS) {
        pending.done = true;
        if (moved) {
          const summary = frameSummary(frames, pending.tap, interval);
          rows.unshift({ label: `${pageName(pending.from)}→${pageName(window.location.pathname)}`, shown: pending.shown ?? '—', ...summary });
          rows.length = Math.min(rows.length, KEPT);
          draw();
        }
      }
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);
}
