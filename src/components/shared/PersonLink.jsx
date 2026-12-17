import { Link } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';

/** Where a person's name leads: the search page, already asked for that name. */
export function personPath(name) {
  return `/search?q=${encodeURIComponent(String(name || '').trim())}`;
}

/**
 * A director's, writer's or actor's name as a link to everything of theirs in the library.
 *
 *   <PersonLink name="Olivia Wilde" />                 the name itself is the link
 *   <PersonLink name={person.name} className="…">…</PersonLink>   something else to tap
 */
export default function PersonLink({ name, className = 'cr-person', children, ...rest }) {
  const { t } = useLanguage();
  return (
    <Link className={className} to={personPath(name)} aria-label={t('personMore', { name })} onClick={ignoreRepeat} {...rest}>
      {children ?? name}
    </Link>
  );
}

/** Several names in a row, each a link, with the list's own separator between them. */
export function PersonLinks({ names, separator = '、' }) {
  return names.map((name, index) => (
    <span key={name}>
      {index ? separator : null}
      <PersonLink name={name} />
    </span>
  ));
}
