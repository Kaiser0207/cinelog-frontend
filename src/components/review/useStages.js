import { useEffect, useState } from 'react';
import { useAfterEntrance } from '../../lib/useAfterEntrance.js';

/**
 * How much of a long page to build, as a count from 0 to `total`.
 *
 *   const built = useStages(8);     // 0 while the page slides in, then 1, 2, 3 ... 8
 *
 * Text is dearest to lay out the first time its characters are used, and doing a whole
 * review in the frame the page arrives in makes the slide stutter. So a page that was
 * tapped into builds its first screen only, and the rest a stage at a time once it has
 * come to rest, each stage in a frame of its own. A page opened directly, reloaded or
 * reached by back/forward gets `total` at once: there is no slide to protect, and going
 * back needs the full height for the scroll position to be restored.
 */
export function useStages(total) {
  const { settled, late } = useAfterEntrance();
  const [stage, setStage] = useState(1);

  useEffect(() => {
    if (!settled || !late || stage >= total) return undefined;
    // After the frame that painted the stage before.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setStage((count) => count + 1));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [settled, late, stage, total]);

  if (!settled) return 0;
  return late ? Math.min(stage, total) : total;
}
