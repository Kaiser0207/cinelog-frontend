import { useLocation } from 'react-router';
import { routeMeta } from '../../lib/routes.js';
import DesktopFrame from './DesktopFrame.jsx';
import TabBar from './TabBar.jsx';
import './shell.css';
import '../shared/shared.css';

/**
 * The frame every page sits in: a phone-width column (centred, with colour either side,
 * from 600px up) and the floating tab bar. A page fills the column edge to edge and
 * leaves `var(--tabbar-space)` of padding under its last block.
 */
export default function Shell({ children }) {
  const { pathname } = useLocation();
  const { tabBar } = routeMeta(pathname);
  return (
    <>
      <DesktopFrame />
      <div className="cr-col" data-tabbar={tabBar ? '' : undefined}>
        {children}
      </div>
      <TabBar />
    </>
  );
}
