import { Link } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { siteNumbers } from '../components/about/aboutModel.js';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { hasCjk } from '../lib/titles.js';
import './AboutPage.css';

const SCORES = ['scoreStory', 'scoreActing', 'scoreCinematography', 'scoreSoundtrack', 'scoreEmotion', 'scorePacing'];

// `href` is a file the server answers, not a page of the app.
const PLACES = [
  { key: 'Diary', to: '/diary' },
  { key: 'Shelf', to: '/' },
  { key: 'Search', to: '/search' },
  { key: 'Stats', to: '/stats' },
  { key: 'Suggest', to: '/suggestions' },
  { key: 'Rss', href: '/rss.xml' },
];

export default function AboutPage() {
  const { t } = useLanguage();
  // This page is not held back for the library: the numbers appear once it is there.
  const { status, items } = useLibrary();
  const numbers = status === 'ready' && items.length > 0 ? siteNumbers(items) : null;
  const title = t('about.title');

  usePageMetadata({
    title: `${title} | CineRooms`,
    description: t('about.metaDescription'),
    path: '/about',
  });

  return (
    <main className="ab">
      <section className="ab-hero">
        <TopBar />
        <p className="ab-kicker cr-mono">{t('about.kicker')}</p>
        <h1 className="ab-title" data-cjk={hasCjk(title) ? '' : undefined}>{title}</h1>
        <p className="ab-lead">{t('about.lead')}</p>
      </section>

      {numbers ? (
        <dl className="ab-nums">
          <div>
            <dd>{numbers.films}</dd>
            <dt className="cr-mono">{t('about.numFilms')}</dt>
          </div>
          <div>
            <dd>{numbers.watches}</dd>
            <dt className="cr-mono">{t('about.numWatches')}</dt>
          </div>
          {numbers.since ? (
            <div>
              <dd>{numbers.since}</dd>
              <dt className="cr-mono">{t('about.numSince')}</dt>
            </div>
          ) : null}
        </dl>
      ) : null}

      <section className="ab-sec" data-tone="paper">
        <h2 className="ab-h2">{t('about.scoreTitle')}</h2>
        <p className="ab-p">{t('about.scoreBody')}</p>
        <ul className="ab-chips">
          {SCORES.map((key) => <li key={key}>{t(key)}</li>)}
        </ul>
        <p className="ab-p ab-quiet">{t('about.scoreNote')}</p>
      </section>

      <section className="ab-sec" data-tone="ink">
        <h2 className="ab-h2">{t('about.hereTitle')}</h2>
        <ul className="ab-places">
          {PLACES.map(({ key, to, href }) => {
            const inner = (
              <>
                <span className="ab-place-text">
                  <strong>{t(`about.here${key}`)}</strong>
                  <span>{t(`about.here${key}Body`)}</span>
                </span>
                <span aria-hidden="true">→</span>
              </>
            );
            return (
              <li key={key}>
                {to ? <Link to={to}>{inner}</Link> : <a href={href}>{inner}</a>}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="ab-sec" data-tone="paper">
        <h2 className="ab-h2">{t('about.creditsTitle')}</h2>
        <ul className="ab-credits">
          <li>{t('about.creditsTmdb')}</li>
          <li>{t('about.creditsMusic')}</li>
          <li>{t('about.creditsFonts')}</li>
          <li>{t('about.creditsOpinion')}</li>
        </ul>
      </section>
      <SiteFooter tone="paper" />
    </main>
  );
}
