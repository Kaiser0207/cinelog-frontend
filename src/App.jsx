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

// The component gallery exists only in development; the production build drops it.
const DevKitPage = import.meta.env.DEV ? lazy(() => import('./pages/DevKitPage')) : null;

// One tap away from home: fetch these chunks once the browser is idle, so the page is
// already there when the transition slides it in.
const WARM = [DiaryPage, SearchPage, StatsPage, CasePage, ReviewPage];

function useWarmChunks() {
  useEffect(() => {
    const warm = () => WARM.forEach((Page) => { Page.preload().catch(() => {}); });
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
