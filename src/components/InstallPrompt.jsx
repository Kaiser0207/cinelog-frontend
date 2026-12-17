import { useState, useEffect } from 'react';
import { useLocation } from 'react-router';
import { useLanguage } from '../i18n/index.jsx';
import './installPrompt.css';

/*
 * InstallPrompt — a banner above the tab bar that nudges mobile visitors to add
 * CineRooms to their home screen. The PWA itself is already installable (valid manifest +
 * apple meta tags in index.html); this component is purely the *prompt UI*.
 *
 * Three real-world cases are handled separately:
 *   • Android  → fire the native install dialog via the captured
 *                `beforeinstallprompt` event (stashed early in main.jsx).
 *   • iOS Safari → Apple has no install API, so show the manual
 *                Share ➔ "Add to Home Screen" hint.
 *   • iOS but inside an in-app webview (Instagram / FB / LINE / Threads) OR a
 *                non-Safari iOS browser (Chrome/Firefox/Edge) → "Add to Home
 *                Screen" is unavailable there, so tell them to open in Safari
 *                first. This is the common path since most traffic arrives from
 *                the Instagram link.
 */

const DISMISS_KEY = 'cineroom_install_dismissed_until';
const VISIT_KEY = 'cineroom_visit_count';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
let recordedPriorVisits = null;

function recordVisit() {
  if (recordedPriorVisits != null) return recordedPriorVisits;
  try {
    const prior = Number(localStorage.getItem(VISIT_KEY) || 0);
    localStorage.setItem(VISIT_KEY, String(Math.min(prior + 1, 1000)));
    recordedPriorVisits = prior;
    return prior;
  } catch {
    recordedPriorVisits = 0;
    return 0;
  }
}

function detectEnv() {
  const ua = navigator.userAgent || '';
  const isStandalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  // IG / FB / LINE / Threads / WeChat / Twitter in-app webviews
  const isInApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Threads|MicroMessenger|Twitter/i.test(ua);
  // iPadOS 13+ reports a desktop Mac UA, so fall back to touch-point sniffing
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  // Only real Safari (not CriOS/FxiOS/EdgiOS, not an in-app webview) can A2HS
  const isIOSSafari = isIOS && !/CriOS|FxiOS|EdgiOS/i.test(ua) && !isInApp;
  return { isStandalone, isIOS, isAndroid, isIOSSafari };
}

function isSnoozed() {
  try {
    return Date.now() < Number(localStorage.getItem(DISMISS_KEY) || 0);
  } catch {
    return false;
  }
}

function snooze(ms) {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + ms));
  } catch {
    /* private mode / storage disabled — just skip persistence */
  }
}

// iOS share glyph (box with an up arrow), used in the Safari hint
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="ip-share" aria-hidden="true">
      <path d="M12 3v13" />
      <path d="M8 7l4-4 4 4" />
      <path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7" />
    </svg>
  );
}

export default function InstallPrompt() {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const [env] = useState(detectEnv);
  const [deferred, setDeferred] = useState(() => window.__deferredInstallPrompt || null);
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [returningVisitor] = useState(() => recordVisit() > 0);

  useEffect(() => {
    // Never interrupt a first visit. Returning visitors see the prompt only
    // after they interact with the page, not on an arbitrary two-second timer.
    if (!returningVisitor || env.isStandalone || isSnoozed()) {
      setDismissed(true);
      return;
    }

    // The event may fire after mount; keep listening and re-stash it.
    const onBeforeInstall = (e) => {
      e.preventDefault();
      window.__deferredInstallPrompt = e;
      setDeferred(e);
    };
    // Installed for real → never nag again on this device.
    const onInstalled = () => {
      window.__deferredInstallPrompt = null;
      setDismissed(true);
      snooze(3650 * 24 * 60 * 60 * 1000); // ~10 years
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    const reveal = () => setReady(true);
    window.addEventListener('pointerdown', reveal, { once: true, passive: true });
    window.addEventListener('keydown', reveal, { once: true });
    window.addEventListener('scroll', reveal, { once: true, passive: true });

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('pointerdown', reveal);
      window.removeEventListener('keydown', reveal);
      window.removeEventListener('scroll', reveal);
    };
  }, [env, returningVisitor]);

  // Decide which card (if any) to show.
  const mode = (() => {
    if (dismissed || env.isStandalone) return null;
    if (env.isIOS) return env.isIOSSafari ? 'ios-safari' : 'ios-other';
    if (env.isAndroid && deferred) return 'android';
    return null;
  })();

  const show = ready && !!mode;

  const handleInstall = async () => {
    if (!deferred) return;
    deferred.prompt();
    try {
      await deferred.userChoice;
    } catch {
      /* user dismissed — ignore */
    }
    window.__deferredInstallPrompt = null;
    setDeferred(null);
    setDismissed(true);
  };

  const handleDismiss = () => {
    snooze(SNOOZE_MS);
    setDismissed(true);
  };

  // Only on the home page, and gone the moment another page opens: a banner that
  // lingered over the next page would take the taps meant for it.
  if (pathname !== '/' || !show) return null;

  return (
    <div className="ip cr-fade-in" role="region" aria-live="polite" aria-label={t('installTitle')}>
      <img src="/icons/icon-192.png" alt="" width="44" height="44" />
      <div className="ip-text">
        <p className="ip-title">{t('installTitle')}</p>
        {mode === 'android' ? <p>{t('installDesc')}</p> : null}
        {mode === 'ios-safari' ? <p>{t('iosInstallHintPre')}<ShareIcon />{t('iosInstallHintPost')}</p> : null}
        {mode === 'ios-other' ? <p>{t('openInSafari')}</p> : null}
      </div>
      {mode === 'android' ? <button type="button" className="ip-install" onClick={handleInstall}>{t('installBtn')}</button> : null}
      <button type="button" className="ip-close" aria-label={t('installDismiss')} onClick={handleDismiss}><span aria-hidden="true">×</span></button>
    </div>
  );
}
