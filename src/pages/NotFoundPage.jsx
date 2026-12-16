import { Link } from 'react-router';
import { useLanguage } from '../i18n/index.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';

export default function NotFoundPage() {
  const { t } = useLanguage();
  return (
    <main className="cr-stub" data-tone="cobalt">
      <div className="cr-stub-body">
        <TopBar />
        <div className="cr-state cr-notfound">
          <span className="cr-mono">404</span>
          <h1 className="cr-state-title">{t('notFoundTitle')}</h1>
          <p>{t('notFoundBody')}</p>
          <Cta as={Link} to="/">{t('notFoundBack')}</Cta>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
