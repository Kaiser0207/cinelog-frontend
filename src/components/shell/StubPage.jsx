import { useLocation } from 'react-router';
import { useLanguage } from '../../i18n/index.jsx';
import SiteFooter from './SiteFooter.jsx';
import { TopBar } from './TopMenu.jsx';

/**
 * Placeholder body for a page nobody has built yet: its name, its address, the top bar
 * and the footer. Each page file swaps this out for the real thing.
 */
export default function StubPage({ name, tone = 'paper' }) {
  const { t } = useLanguage();
  const { pathname, search } = useLocation();
  return (
    <main className="cr-stub" data-tone={tone}>
      <div className="cr-stub-body">
        <TopBar />
        <p className="cr-mono">{pathname}{search}</p>
        <h1>{t(`${name}.title`)}</h1>
      </div>
      <SiteFooter />
    </main>
  );
}
