import { useLanguage } from '../../i18n/index.jsx';
import { Cta } from './Pill.jsx';

/**
 * The three things a page shows instead of its content.
 *
 *   <Loading />
 *   <LoadError onRetry={retry} error={error} />     error.status 404 gets its own wording
 *   <Empty title="這個月沒有紀錄">可以先記一筆。</Empty>
 *
 * Each fills the space its parent gives it and takes the parent's colours.
 */

export function Loading({ label, className = '' }) {
  const { t } = useLanguage();
  return (
    <div className={`cr-state cr-state-loading ${className}`.trim()} role="status" aria-live="polite">
      <span className="cr-state-wm" aria-hidden="true">CINEROOMS</span>
      <span className="cr-mono">{label || t('loading')}</span>
    </div>
  );
}

export function LoadError({ onRetry, error, title, children, className = '' }) {
  const { t } = useLanguage();
  // 404 on the library means the server is still the old version, not that the visitor is offline.
  const body = children || (error?.status === 404 ? t('loadErrorOutdated') : t('loadErrorBody'));
  return (
    <div className={`cr-state cr-state-error ${className}`.trim()} role="alert">
      <span className="cr-mono">{error?.status ? `ERROR ${error.status}` : 'ERROR'}</span>
      <h1 className="cr-state-title">{title || t('loadErrorTitle')}</h1>
      <p>{body}</p>
      {onRetry ? <Cta onClick={onRetry} arrow="↻">{t('retry')}</Cta> : null}
    </div>
  );
}

export function Empty({ title, children, className = '' }) {
  const { t } = useLanguage();
  return (
    <div className={`cr-state cr-state-empty ${className}`.trim()}>
      <h2 className="cr-state-title">{title || t('emptyTitle')}</h2>
      {children ? <p>{children}</p> : null}
    </div>
  );
}
