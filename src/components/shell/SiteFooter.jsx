import { useLanguage } from '../../i18n/index.jsx';
import { useAdminMultiTap } from './adminEntry.js';

/**
 * Goes at the very bottom of a page: the copyright line (five taps on it open the
 * admin login), and the TMDB notice and logo their terms ask for. It already leaves
 * room for the tab bar underneath.
 *
 *   <SiteFooter />              on ink
 *   <SiteFooter tone="paper" /> on the near-white ground
 */
export default function SiteFooter({ tone = 'ink', className = '' }) {
  const { t } = useLanguage();
  const onTap = useAdminMultiTap();
  const year = new Date().getFullYear();
  return (
    <footer className={`cr-footer ${className}`.trim()} data-tone={tone}>
      <button type="button" className="cr-footer-rights cr-mono" onClick={onTap}>
        {t('footerRights', { year })}
      </button>
      <div className="cr-footer-tmdb">
        <img src="/tmdb.svg" alt="TMDB" width="92" height="12" loading="lazy" />
        <p>{t('tmdbNotice')}</p>
      </div>
    </footer>
  );
}
