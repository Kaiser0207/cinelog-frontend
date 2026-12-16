import { Link, useLocation } from 'react-router';
import { useAdmin } from '../AdminAuth.jsx';
import { useLanguage } from '../../i18n/index.jsx';
import { TABS, routeMeta } from '../../lib/routes.js';
import { prefersReducedMotion } from '../../lib/motion.js';
import Liquid from './Liquid.jsx';

const ICONS = {
  home: <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />,
  diary: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  stats: <path d="M5 20V11M12 20V5M19 20v-6" />,
};
const LABELS = { home: 'tabHome', diary: 'tabDiary', search: 'tabSearch', stats: 'tabStats' };
const ADD = { key: 'add', path: '/add' };

/**
 * The floating bar at the bottom: home, diary, search, stats, and for the admin a plus
 * in the middle. The selected ground slides like liquid. On pages that belong to no
 * tab the bar stays but nothing is lit; on full-screen pages it slides away.
 */
export default function TabBar() {
  const { pathname } = useLocation();
  const { isAdmin } = useAdmin();
  const { t } = useLanguage();
  const meta = routeMeta(pathname);
  const tabs = isAdmin ? [TABS[0], TABS[1], ADD, TABS[2], TABS[3]] : TABS;
  const index = tabs.findIndex((tab) => tab.key === meta.tab);
  const hidden = !meta.tabBar;

  // Tapping the tab you are already on goes back to the top of it.
  const onTap = (tab) => (event) => {
    if (tab.key !== meta.tab || pathname !== tab.path) return;
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <nav className="cr-tabbar" aria-label={t('tabsLabel')} data-hidden={hidden ? '' : undefined} inert={hidden}>
      <Liquid index={index} count={tabs.length} />
      {tabs.map((tab) => {
        const current = tab.key === meta.tab ? 'page' : undefined;
        if (tab.key === 'add') {
          return (
            <Link key="add" to="/add" className="cr-tab cr-tab-plus" aria-label={t('tabAdd')} aria-current={current}>
              <i>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18" /></svg>
              </i>
            </Link>
          );
        }
        return (
          <Link key={tab.key} to={tab.path} className="cr-tab" aria-current={current} onClick={onTap(tab)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[tab.key]}</svg>
            {t(LABELS[tab.key])}
          </Link>
        );
      })}
    </nav>
  );
}
