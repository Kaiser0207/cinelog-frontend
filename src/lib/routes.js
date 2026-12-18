// What the shell needs to know about a path: which tab it lights, whether the tab bar
// shows, and whether the page can assume the library has loaded.

export const TABS = [
  { key: 'home', path: '/' },
  { key: 'diary', path: '/diary' },
  { key: 'search', path: '/search' },
  { key: 'stats', path: '/stats' },
];

const RULES = [
  [/^\/wrap\/[^/]+$/, { tabBar: false, library: true }],
  [/^\/case\/[^/]+$/, { library: true }],
  [/^\/review\/[^/]+\/share$/, { tabBar: false }],
  [/^\/review\/[^/]+$/, {}],
  [/^\/add$/, { tab: 'add', library: true }],
  [/^\/edit\/[^/]+$/, { tabBar: false }],
  [/^\/suggestions$/, {}],
  [/^\/about$/, {}],
  [/^\/lists$/, { library: true }],
  [/^\/lists\/[^/]+\/edit$/, { tabBar: false, library: true }],
  [/^\/lists\/[^/]+$/, { library: true }],
  [/^\/admin(\/.*)?$/, { tabBar: false }],
  [/^\/dev\/kit$/, { library: true }],
];

function normalize(pathname) {
  const path = (pathname || '/').replace(/\/+$/, '');
  return path || '/';
}

export function routeMeta(pathname) {
  const path = normalize(pathname);
  const tab = TABS.find((entry) => entry.path === path);
  if (tab) return { tab: tab.key, tabBar: true, library: true, deep: false };
  const rule = RULES.find(([pattern]) => pattern.test(path));
  return { tab: null, tabBar: true, library: false, deep: true, ...(rule ? rule[1] : {}) };
}

/**
 * Which way the new page comes in. Between tabs it follows their order on the bar;
 * going into a deeper page it rises, and coming back out it drops.
 */
export function transitionKind(from, to, navigationType = 'PUSH') {
  const a = routeMeta(from);
  const b = routeMeta(to);
  if (b.deep) return a.deep && navigationType === 'POP' ? 'down' : 'up';
  if (a.deep) return 'down';
  const index = (meta) => TABS.findIndex((entry) => entry.key === meta.tab);
  return index(b) >= index(a) ? 'left' : 'right';
}
