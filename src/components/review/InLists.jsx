import { Link } from 'react-router';
import { useListsOnce } from '../../api/lists.js';
import { useLibrary } from '../../api/library.jsx';
import { useLanguage } from '../../i18n/index.jsx';
import { listsHolding } from '../lists/listModel.js';
import { ignoreRepeat } from '../shelf/ignoreRepeat.js';

/**
 * Under a review's score, a line for each list the film is in and its place there,
 * leading to that list. A film in no list gets nothing, so its page is as it was.
 * The lists are read once a visit (useListsOnce).
 */
export default function InLists({ id }) {
  const { t } = useLanguage();
  const { byId } = useLibrary();
  const lists = useListsOnce();
  const rows = listsHolding(lists, id, byId);
  if (!rows.length) return null;
  return (
    <nav className="rv-lists" aria-label={t('lists.inLabel')}>
      {rows.map(({ list, at }) => (
        <Link key={list.id} className="rv-list cr-press" to={`/lists/${list.id}`} onClick={ignoreRepeat}>
          <span className="cr-mono">{t('lists.in')}</span>
          <b>{t('lists.inRow', { title: list.title, n: at })}</b>
          <span aria-hidden="true">→</span>
        </Link>
      ))}
    </nav>
  );
}
