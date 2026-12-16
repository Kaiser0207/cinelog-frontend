import { useRef } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { displayTitle, hasCjk, titleSegments } from '../../lib/titles.js';
import { useFit } from './useFit.js';

/**
 * A film's title in the interface language.
 *
 *   <FilmTitle item={item} as="h1" fit max={3} />
 *
 * A CJK title only wraps after a colon, an interpunct, a dash or a space, so a word is
 * never cut in half. With `fit`, a title that still overflows its box, or runs past
 * `max` lines, shrinks as a whole (never below `min` px). The font itself comes from
 * the caller's CSS; pass `text` to set any string instead of an item's title.
 */
export default function FilmTitle({ item, text, as: Tag = 'h2', fit = false, max, min = 22, lang: forcedLang, className = '', ...rest }) {
  const { lang } = useLanguage();
  const title = text ?? displayTitle(item, forcedLang || lang);
  const cjk = hasCjk(title);
  const segments = titleSegments(title);
  const ref = useRef(null);

  useFit(ref, (el) => {
    el.style.fontSize = '';
    if (!fit) return;
    const style = getComputedStyle(el);
    let size = parseFloat(style.fontSize);
    // Line height as a multiple of the font size, so it can be re-derived as the size drops.
    const ratio = (parseFloat(style.lineHeight) || size * 1.2) / size;
    const overflows = () => {
      if (el.scrollWidth > el.clientWidth + 1) return true;
      return max ? Math.round(el.scrollHeight / (size * ratio)) > max : false;
    };
    while (size > min && overflows()) {
      size -= 1;
      el.style.fontSize = `${size}px`;
    }
  }, [title, fit, max, min]);

  return (
    <Tag ref={ref} className={`cr-title ${className}`.trim()} data-fit={fit ? '' : undefined} data-cjk={cjk ? '' : undefined} lang={cjk ? undefined : 'en'} {...rest}>
      {cjk
        ? segments.map((segment, i) => (
          // A plain space between the pieces is where the line is allowed to break.
          <span key={i}>{i > 0 ? ' ' : ''}<span className="cr-tseg">{segment}</span></span>
        ))
        : title}
    </Tag>
  );
}
