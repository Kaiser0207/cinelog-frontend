import { Activity, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Route, Routes } from 'react-router';
import { useLibrary } from '../../api/library.jsx';
import { whenIdle } from '../../lib/whenIdle.js';

// After the library is in and the stats have been asked for ahead (App.jsx, 5s).
const START_MS = 8000;
const CHECK_MS = 500;
const GIVE_UP_MS = 10000;

// Once per visit: what it is for, the first run of each page's code, happens only once.
let done = false;

/**
 * The tabs, each built once out of sight while the browser has nothing to do, then
 * dropped. Otherwise the first visit to a tab is the first time its code runs at all,
 * and a phone runs code it has never run before far more slowly: on the owner's iPhone,
 * 109–119ms from tap to first frame the first time, 41–63ms every time after.
 *
 * Built hidden (React's <Activity mode="hidden">): at the lowest priority, so a tap
 * always goes first, and with none of the pages' effects run, so nothing is fetched,
 * focused, listened to or written to the address. Into containers that are not in the
 * document, so the page never holds a second copy of anything. When every copy has been
 * put together, or after a while regardless, it goes, and `performance` gets a
 * 'cr-prebuilt' mark saying how many were built.
 *
 *   <Prebuild pages={[['/diary', DiaryPage], ['/stats', StatsPage, (items) => promise], …]} />
 *
 * Pages are made by App.jsx's page(). The optional third entry is what the page needs
 * in before it is worth building; it is handed the library and returns a promise.
 */
export default function Prebuild({ pages }) {
  const { status, items } = useLibrary();
  const [targets, setTargets] = useState(null); // [{ path, Page, box }]

  useEffect(() => {
    if (done || targets || status !== 'ready') return undefined;
    let live = true;
    const cancel = whenIdle(() => {
      Promise.all(pages.map(([, Page, needs]) => Promise.all([Page.preload(), needs?.(items)]))).then(() => {
        if (live) setTargets(pages.map(([path, Page]) => ({ path, Page, box: document.createElement('div') })));
      }, () => {});
    }, START_MS);
    return () => {
      live = false;
      cancel();
    };
  }, [status, items, targets, pages]);

  useEffect(() => {
    if (!targets) return undefined;
    const deadline = performance.now() + GIVE_UP_MS;
    let timer = 0;
    const check = () => {
      const built = targets.filter(({ box }) => box.firstElementChild).length;
      if (built < targets.length && performance.now() < deadline) {
        timer = window.setTimeout(check, CHECK_MS);
        return;
      }
      done = true;
      performance.mark?.('cr-prebuilt', { detail: { built, of: targets.length } });
      setTargets(null);
    };
    timer = window.setTimeout(check, CHECK_MS);
    return () => window.clearTimeout(timer);
  }, [targets]);

  if (!targets) return null;
  return (
    <Activity mode="hidden">
      {targets.map(({ path, Page, box }) => createPortal(
        <Routes location={{ pathname: path, search: '', hash: '', state: null, key: 'prebuild' }}>
          <Route path={path} element={<Page />} />
        </Routes>,
        box,
        path,
      ))}
    </Activity>
  );
}
