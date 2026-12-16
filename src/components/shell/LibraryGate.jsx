import { useLibrary } from '../../api/library.jsx';
import { routeMeta } from '../../lib/routes.js';
import { Loading, LoadError } from '../shared/StateViews.jsx';

/**
 * Holds back the pages that are built from the library until it has loaded, and shows
 * the loading or failure screen in their place. A page behind this gate can read
 * useLibrary() and count on status being 'ready'. Which paths are gated is decided in
 * lib/routes.js.
 */
export default function LibraryGate({ pathname, children }) {
  const { status, error, retry } = useLibrary();
  if (!routeMeta(pathname).library || status === 'ready') return children;
  if (status === 'error') return <LoadError error={error} onRetry={retry} />;
  return <Loading />;
}
