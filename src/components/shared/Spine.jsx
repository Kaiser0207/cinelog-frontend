import { useRef } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { cssVars } from '../../lib/colors.js';
import { displayTitle, hasCjk } from '../../lib/titles.js';
import { useFit } from './useFit.js';

const MIN_FONT_PX = 9;

/**
 * A DVD spine: coloured body with the title running down it, a white barcode band,
 * and a foot block with the site initials. No score. Shared by the shelf and by the
 * side of the 3D case.
 *
 *   <Spine item={item} as="button" onClick={…} />      shelf size, 42 x 262
 *   <Spine item={item} size="case" />                  fills the case's side face
 *
 * The three Latin faces take turns by film id. A title that does not fit first shrinks,
 * then wraps onto a second column. Colours come from item.colors unless `vars` is given.
 */
export default function Spine({ item, size = 'shelf', as: Tag = 'span', vars, lang: forcedLang, className = '', style, ...rest }) {
  const { lang } = useLanguage();
  const title = displayTitle(item, forcedLang || lang);
  const cjk = hasCjk(title);
  const ref = useRef(null);

  useFit(ref, (root) => {
    const el = root.querySelector('.cr-spine-t');
    if (!el) return;
    el.style.fontSize = '';
    el.style.whiteSpace = 'nowrap';
    el.style.lineHeight = '';
    let fontSize = parseFloat(getComputedStyle(el).fontSize);
    const overflows = () => el.scrollHeight > el.clientHeight + 1;
    while (overflows() && fontSize > MIN_FONT_PX) {
      fontSize -= 0.5;
      el.style.fontSize = `${fontSize}px`;
    }
    if (overflows()) {
      el.style.whiteSpace = 'normal';
      el.style.lineHeight = '1.04';
    }
  }, [title, size]);

  const buttonProps = Tag === 'button' ? { type: 'button' } : {};
  return (
    <Tag
      ref={ref}
      className={`cr-spine ${className}`.trim()}
      data-size={size}
      style={{ ...(vars || cssVars(item?.colors)), ...style }}
      {...buttonProps}
      {...rest}
    >
      <span className="cr-spine-t" data-face={cjk ? 'cjk' : (item?.id ?? 0) % 3} lang={cjk ? undefined : 'en'}>{title}</span>
      <span className="cr-spine-band" aria-hidden="true" />
      <span className="cr-spine-foot" aria-hidden="true">CR</span>
    </Tag>
  );
}
