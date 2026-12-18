import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { useAdmin } from '../AdminAuth.jsx';
import { useToast } from '../Toast.jsx';
import { useLanguage } from '../../i18n/index.jsx';
import { useDialogA11y } from '../../utils/dialogA11y.js';
import { downloadBackup } from '../../utils/exportBackup.js';
import Pill from '../shared/Pill.jsx';
import Seg from '../shared/Seg.jsx';
import { useAdminLongPress } from './adminEntry.js';
import { warmInbox } from '../../api/inbox.js';

const CLOSE_MS = 160;

// The CINEROOMS wordmark. Holding it for a second opens the admin login.
export function Wordmark({ className = '' }) {
  const { t } = useLanguage();
  const press = useAdminLongPress();
  return (
    <span className={`cr-wm ${className}`.trim()} role="img" aria-label={t('wordmarkLabel')} {...press}>
      CINEROOMS
    </span>
  );
}

/**
 * The row at the top of a page: wordmark on the left, menu button on the right.
 * It has no ground of its own; put it inside the page's first block.
 */
export function TopBar({ className = '' }) {
  return (
    <div className={`cr-topbar ${className}`.trim()}>
      <Wordmark />
      <TopMenu />
    </div>
  );
}

/**
 * The menu button and the sheet it opens: suggestion box, language, about; and for
 * the admin the inbox (in place of the suggestion box), devices, old-data backfill,
 * export and log out.
 */
export default function TopMenu() {
  const { t, lang, setLang } = useLanguage();
  const { isAdmin, password, logout, openDeviceManager } = useAdmin();
  const { addToast } = useToast();
  const { pathname } = useLocation();
  const [state, setState] = useState('closed'); // 'closed' | 'open' | 'closing'
  const [exporting, setExporting] = useState(false);
  const panelRef = useRef(null);
  const timer = useRef(null);

  const close = useCallback(() => {
    setState((prev) => (prev === 'open' ? 'closing' : prev));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('closed'), CLOSE_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Following a link in the sheet closes it; so does any other route change.
  const openedAt = useRef(pathname);
  useEffect(() => {
    if (state === 'open' && openedAt.current !== pathname) {
      window.clearTimeout(timer.current);
      setState('closed');
    }
  }, [pathname, state]);

  useDialogA11y({ open: state === 'open', containerRef: panelRef, onClose: close });

  const open = () => {
    // The owner's inbox is the first item: have it read by the time it is tapped.
    if (isAdmin) warmInbox();
    openedAt.current = pathname;
    window.clearTimeout(timer.current);
    setState('open');
  };

  const exportAll = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const summary = await downloadBackup(password);
      addToast(t('exportDone', summary), 'success');
    } catch (error) {
      console.error('Failed to export backup:', error);
      addToast(t('exportFailed'), 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <Pill as="button" dot className="cr-menu-btn" aria-haspopup="dialog" aria-expanded={state === 'open'} onClick={open}>
        {t('menu')}
      </Pill>
      {state !== 'closed' && createPortal(
        <div className="cr-menu" data-state={state} onClick={close}>
          <div
            ref={panelRef}
            className="cr-menu-panel"
            role="dialog"
            aria-modal="true"
            aria-label={t('menu')}
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="cr-topbar">
              <span className="cr-wm" aria-hidden="true">CINEROOMS</span>
              <Pill as="button" className="cr-menu-close" onClick={close}>
                {t('menuClose')}<span aria-hidden="true">✕</span>
              </Pill>
            </div>

            <nav className="cr-menu-nav" aria-label={t('menu')}>
              <Link to="/suggestions" onClick={close}>
                <span>{isAdmin ? t('menuInbox') : t('menuSuggest')}</span><span aria-hidden="true">→</span>
              </Link>
              <Link to="/lists" onClick={close}>
                <span>{t('menuLists')}</span><span aria-hidden="true">→</span>
              </Link>
              <Link to="/about" onClick={close}>
                <span>{t('menuAbout')}</span><span aria-hidden="true">→</span>
              </Link>
            </nav>

            <div className="cr-menu-row">
              <span className="cr-mono">{t('menuLanguage')}</span>
              <Seg
                name={t('menuLanguage')}
                value={lang}
                onChange={setLang}
                options={[{ value: 'zh', label: t('langZh') }, { value: 'en', label: t('langEn') }]}
              />
            </div>

            {isAdmin && (
              <div className="cr-menu-admin">
                <span className="cr-mono">{t('menuAdmin')}</span>
                <button type="button" onClick={() => { close(); openDeviceManager(); }}>{t('menuDevices')}</button>
                <Link to="/admin/data" onClick={close}>{t('menuBackfill')}</Link>
                <button type="button" onClick={exportAll} disabled={exporting} aria-busy={exporting}>{t('exportAll')}</button>
                <button type="button" onClick={() => { logout(); addToast(t('loggedOut'), 'info'); close(); }}>{t('menuLogout')}</button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
