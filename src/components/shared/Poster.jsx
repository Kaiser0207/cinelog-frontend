import { useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { tmdb } from '../../lib/img.js';
import { displayTitle } from '../../lib/titles.js';

/**
 * A film's poster at a TMDB width (92 154 185 342 500 780), always 2:3.
 *
 *   <Poster item={item} w={342} />
 *   <Poster item={item} w={185} decorative />     alt="" when the title is printed next to it
 *
 * While it loads the box shows the film colour (--c, when a parent has set it); a film
 * with no poster, or one that fails to load, gets the title on that colour instead.
 */
export default function Poster({ item, w = 342, decorative = false, eager = false, className = '', ...rest }) {
  const { lang, t } = useLanguage();
  const [failed, setFailed] = useState(false);
  const title = displayTitle(item, lang);
  const src = tmdb(item?.poster_path, w);

  if (!src || failed) {
    return (
      <span className={`cr-poster cr-poster-none ${className}`.trim()} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : title} aria-hidden={decorative ? 'true' : undefined} {...rest}>
        <span aria-hidden="true">{title}</span>
      </span>
    );
  }
  return (
    <img
      className={`cr-poster ${className}`.trim()}
      src={src}
      alt={decorative ? '' : t('posterAlt', { title })}
      width={w}
      height={Math.round(w * 1.5)}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      {...rest}
    />
  );
}
