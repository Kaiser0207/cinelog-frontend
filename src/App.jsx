import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router';
import { MotionConfig } from 'framer-motion';
import { ToastProvider } from './components/Toast';
import { AdminProvider } from './components/AdminAuth';
import { LanguageProvider } from './i18n/index.jsx';
import { LibraryProvider } from './api/library.jsx';
import { FilmAudioProvider } from './audio/FilmAudio.jsx';
import InstallPrompt from './components/InstallPrompt';
import RouteMetadata from './components/RouteMetadata';
import Shell from './components/shell/Shell.jsx';
import PageTransition from './components/shell/PageTransition.jsx';
import LibraryGate from './components/shell/LibraryGate.jsx';
import { Loading } from './components/shared/StateViews.jsx';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

// The shell moves the scroll itself (top of a new page, back to where you were on
// back/forward), so the browser must not also restore an old offset.
if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual';
}

// Home is in the first bundle; every other page is its own chunk.
const loaders = {
  diary: () => import('./pages/DiaryPage'),
  search: () => import('./pages/SearchPage'),
  stats: () => import('./pages/StatsPage'),
  wrap: () => import('./pages/WrapPage'),
  case: () => import('./pages/CasePage'),
  review: () => import('./pages/ReviewPage'),
  share: () => import('./pages/SharePage'),
  add: () => import('./pages/AddPage'),
  edit: () => import('./pages/EditPage'),
  suggestions: () => import('./pages/SuggestionsPage'),
  about: () => import('./pages/AboutPage'),
  data: () => import('./pages/DataPage'),
};
const DiaryPage = lazy(loaders.diary);
const SearchPage = lazy(loaders.search);
const StatsPage = lazy(loaders.stats);
const WrapPage = lazy(loaders.wrap);
const CasePage = lazy(loaders.case);
const ReviewPage = lazy(loaders.review);
const SharePage = lazy(loaders.share);
const AddPage = lazy(loaders.add);
const EditPage = lazy(loaders.edit);
const SuggestionsPage = lazy(loaders.suggestions);
const AboutPage = lazy(loaders.about);
const DataPage = lazy(loaders.data);

// The component gallery exists only in development; the production build drops it.
const DevKitPage = import.meta.env.DEV ? lazy(() => import('./pages/DevKitPage')) : null;

// One tap away from home: fetch these chunks once the browser is idle, so the page is
// already there when the transition slides it in.
const WARM = ['diary', 'search', 'stats', 'case'];

function useWarmChunks() {
  useEffect(() => {
    const warm = () => WARM.forEach((name) => { loaders[name]().catch(() => {}); });
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 2000);
    return () => window.clearTimeout(id);
  }, []);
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
    <MotionConfig reducedMotion="user">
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
                  </Shell>
                </FilmAudioProvider>
              </BrowserRouter>
            </LibraryProvider>
          </ToastProvider>
        </AdminProvider>
      </LanguageProvider>
    </MotionConfig>
  );
}
