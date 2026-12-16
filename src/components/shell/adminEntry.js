import { useCallback, useEffect, useRef } from 'react';
import { useAdmin } from '../AdminAuth.jsx';

const LONG_PRESS_MS = 1000;
const TAPS = 5;
const TAP_WINDOW_MS = 2000;

// The two hidden ways in. Logged out, they open the login; logged in, the device manager.
function useOpenAdmin() {
  const { isAdmin, requireAuth, openDeviceManager } = useAdmin();
  return useCallback(() => {
    if (isAdmin) openDeviceManager();
    else requireAuth(() => {});
  }, [isAdmin, requireAuth, openDeviceManager]);
}

// Hold for one second (the wordmark). Spread the result onto the element.
export function useAdminLongPress() {
  const open = useOpenAdmin();
  const timer = useRef(null);
  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);
  return {
    onPointerDown: (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      cancel();
      timer.current = window.setTimeout(open, LONG_PRESS_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    // A long press on a phone would otherwise raise the text-selection callout.
    onContextMenu: (event) => event.preventDefault(),
  };
}

// Five taps in a row (the footer copyright). Returns the click handler.
export function useAdminMultiTap() {
  const open = useOpenAdmin();
  const count = useRef(0);
  const timer = useRef(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback(() => {
    window.clearTimeout(timer.current);
    count.current += 1;
    if (count.current >= TAPS) {
      count.current = 0;
      open();
      return;
    }
    timer.current = window.setTimeout(() => { count.current = 0; }, TAP_WINDOW_MS);
  }, [open]);
}
