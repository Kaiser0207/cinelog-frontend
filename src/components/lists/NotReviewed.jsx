import { useLanguage } from '../../i18n/index.jsx';

/** Said of a film on a list that was never logged, where its score would be. */
export default function NotReviewed({ small = false }) {
  const { t } = useLanguage();
  return <span className={`ls-unreviewed cr-mono${small ? ' ls-unreviewed-s' : ''}`}>{t('lists.notReviewed')}</span>;
}
