import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router';
import { Analytics } from '@vercel/analytics/react';
import { ToastProvider } from './components/Toast';
import { AdminProvider } from './components/AdminAuth';
import { LanguageProvider } from './i18n/index.jsx';
import { LibraryProvider, useLibrary } from './api/library.jsx';
import { FilmAudioProvider } from './audio/FilmAudio.jsx';
import InstallPrompt from './components/InstallPrompt';
import RouteMetadata from './components/RouteMetadata';
import Shell from './components/shell/Shell.jsx';
import PageTransition from './components/shell/PageTransition.jsx';
import LibraryGate from './components/shell/LibraryGate.jsx';
import Prebuild from './components/shell/Prebuild.jsx';
import { Loading } from './components/shared/StateViews.jsx';
import { warmLibraryData } from './components/stats/useLibraryData.js';
import { whenIdle } from './lib/whenIdle.js';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

// The shell moves the scroll itself (top of a new page, back to where you were on
// back/forward), so the browser must not also restore an old offset.
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

// Home is in the first bundle; every other page is its own chunk.
//
// React.lazy suspends on the first render of a component even when its chunk is
// already in memory, and React then keeps the fallback up for ~300ms — a blank
// flash in the middle of the slide-in. Once a chunk has been fetched (warmed on
// idle or on press) the loader hands back a thenable that resolves synchronously,
// so the page renders in the same pass with no fallback at all.
function page(load) {
  let loaded = null;
  let pending = null;
  const preload = () => {
    pending ||= load().then((mod) => { loaded = mod; return mod; });
    pending.catch(() => { pending = null; });
    return pending;
  };
  const Component = lazy(() => (loaded ? { then: (resolve) => resolve(loaded) } : preload()));
  Component.preload = preload;
  return Component;
}

const DiaryPage = page(() => import('./pages/DiaryPage'));
const SearchPage = page(() => import('./pages/SearchPage'));
const StatsPage = page(() => import('./pages/StatsPage'));
const WrapPage = page(() => import('./pages/WrapPage'));
const CasePage = page(() => import('./pages/CasePage'));
const ReviewPage = page(() => import('./pages/ReviewPage'));
const SharePage = page(() => import('./pages/SharePage'));
const AddPage = page(() => import('./pages/AddPage'));
const EditPage = page(() => import('./pages/EditPage'));
const SuggestionsPage = page(() => import('./pages/SuggestionsPage'));
const AboutPage = page(() => import('./pages/AboutPage'));
const DataPage = page(() => import('./pages/DataPage'));
const ListsIndex = page(() => import('./pages/ListsPage').then((mod) => ({ default: mod.ListsIndex })));
const ListPage = page(() => import('./pages/ListsPage').then((mod) => ({ default: mod.ListPage })));
const ListEditPage = page(() => import('./pages/ListEditPage'));

// The component gallery exists only in development; the production build drops it.
const DevKitPage = import.meta.env.DEV ? lazy(() => import('./pages/DevKitPage')) : null;

// Fetched once the browser is idle, so a page is already there when the transition
// slides it in: first the ones a tap away from home, a moment later all the others
// (together they are smaller than one poster).
const WARM_FIRST = [DiaryPage, SearchPage, StatsPage, CasePage, ReviewPage];
const WARM_NEXT = [SuggestionsPage, AboutPage, ListsIndex, WrapPage, SharePage, AddPage, EditPage, DataPage];

// Fetching a page is not all of it: the first time its code runs is slow on a phone too.
// These, the tabs, are also built once out of sight (shell/Prebuild.jsx); the statistics
// once its numbers are in, or all it would build is its loading screen.
const PREBUILD = [
  ['/diary', DiaryPage],
  ['/search', SearchPage],
  ['/stats', StatsPage, (items) => warmLibraryData(items, '/api/stats', { year: 'all' })],
];

function useWarmChunks() {
  const { items, status } = useLibrary();
  useEffect(() => {
    const warm = (pages) => pages.forEach((Page) => { Page.preload().catch(() => {}); });
    let cancelNext = () => {};
    const cancelFirst = whenIdle(() => {
      warm(WARM_FIRST);
      cancelNext = whenIdle(() => warm(WARM_NEXT), 6000);
    }, 4000);
    return () => {
      cancelFirst();
      cancelNext();
    };
  }, []);
  // The statistics tab asks the server for its numbers; asked for ahead, it opens at once.
  useEffect(() => {
    if (status !== 'ready' || !items.length) return undefined;
    return whenIdle(() => warmLibraryData(items, '/api/stats', { year: 'all' }), 5000);
  }, [status, items]);
}

function Pages() {
  useWarmChunks();
  return (
    <PageTransition>
      {(location) => (
        <LibraryGate pathname={location.pathname}>
          <Suspense fallback={<Loading />}>
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/diary" element={<DiaryPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/wrap/:year" element={<WrapPage />} />
              <Route path="/case/:id" element={<CasePage />} />
              <Route path="/review/:id" element={<ReviewPage />} />
              <Route path="/review/:id/share" element={<SharePage />} />
              <Route path="/add" element={<AddPage />} />
              <Route path="/edit/:id" element={<EditPage />} />
              <Route path="/suggestions" element={<SuggestionsPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/lists" element={<ListsIndex />} />
              <Route path="/lists/:id" element={<ListPage />} />
              <Route path="/lists/:id/edit" element={<ListEditPage />} />
              <Route path="/admin/data" element={<DataPage />} />
              {DevKitPage && <Route path="/dev/kit" element={<DevKitPage />} />}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </LibraryGate>
      )}
    </PageTransition>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AdminProvider>
        <ToastProvider>
          <LibraryProvider>
            <BrowserRouter>
              <FilmAudioProvider>
                <RouteMetadata />
                {/* Inside the router: it hides itself everywhere but the home page. */}
                <InstallPrompt />
                <Shell>
                  <Pages />
                  <Prebuild pages={PREBUILD} />
                </Shell>
              </FilmAudioProvider>
            </BrowserRouter>
          </LibraryProvider>
        </ToastProvider>
      </AdminProvider>
      <Analytics />
    </LanguageProvider>
  );
}
