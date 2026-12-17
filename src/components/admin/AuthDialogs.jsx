import { useCallback, useEffect, useRef, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { ApiError, apiGet, apiSend } from '../../api/client.js';
import { useLanguage } from '../../i18n/index.jsx';
import { useDialogA11y } from '../../utils/dialogA11y.js';
import './authDialogs.css';

function Sheet({ labelledBy, onClose, initialFocus, children }) {
  const panel = useRef(null);
  useDialogA11y({ containerRef: panel, initialFocusRef: initialFocus, onClose });
  return (
    <div className="au cr-fade-in" onClick={onClose}>
      <div ref={panel} className="au-panel" role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function Head({ id, crumb, display, onClose }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="au-top">
        <p className="cr-mono">{crumb}</p>
        <button type="button" className="au-close" aria-label={t('close')} onClick={onClose}><span aria-hidden="true">×</span></button>
      </div>
      <h2 id={id} className="au-title">{display}</h2>
    </>
  );
}

const loginErrorKey = (error) => (error?.status === 429 ? 'auth.tooMany' : error?.status === 0 ? 'auth.offline' : 'auth.wrong');

/** The password prompt. A device bound earlier is offered its passkey first, once. */
export function LoginDialog({ onVerified, onClose, expired = false }) {
  const { t } = useLanguage();
  const field = useRef(null);
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState('');
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current || !window.PublicKeyCredential) return;
    asked.current = true;
    (async () => {
      try {
        const options = await apiSend('POST', '/api/auth/passkey/login-challenge', undefined, { admin: false, invalidate: false });
        const answer = await startAuthentication({ optionsJSON: options });
        const result = await apiSend('POST', '/api/auth/passkey/login-verify', answer, { admin: false, invalidate: false });
        if (result?.status === 'ok' && result.token) onVerified(result.token);
      } catch {
        /* no passkey, cancelled or refused: the password field is right there */
      }
    })();
  }, [onVerified]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !password.trim()) return;
    setBusy(true);
    setErrorKey('');
    try {
      const result = await apiSend('POST', '/api/auth/verify', { password }, { admin: false, invalidate: false });
      if (!result?.success || !result.token) throw new ApiError(401, 'no token', '/api/auth/verify');
      onVerified(result.token);
    } catch (error) {
      setErrorKey(loginErrorKey(error));
      setBusy(false);
    }
  };

  return (
    <Sheet labelledBy="au-login-title" onClose={onClose} initialFocus={field}>
      <Head id="au-login-title" crumb={t('auth.crumb')} display={t('auth.display')} onClose={onClose} />
      {expired ? <p className="au-note" role="status">{t('auth.expired')}</p> : <p className="au-note">{t('auth.intro')}</p>}
      <form className="au-form" onSubmit={submit}>
        <label className="au-field">
          <span className="cr-mono">{t('auth.passwordLabel')}</span>
          <span className="au-input">
            <input
              ref={field}
              type={shown ? 'text' : 'password'}
              value={password}
              autoComplete="current-password"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck="false"
              onChange={(event) => { setPassword(event.target.value); setErrorKey(''); }}
            />
            <button type="button" className="au-link" aria-pressed={shown} onClick={() => setShown((on) => !on)}>{t(shown ? 'auth.hide' : 'auth.show')}</button>
          </span>
        </label>
        {errorKey ? <p className="au-error" role="alert">{t(errorKey)}</p> : null}
        <button type="submit" className="cr-cta au-submit" disabled={busy || !password.trim()} aria-busy={busy || undefined}>
          <span>{busy ? t('auth.verifying') : t('auth.submit')}</span>
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </Sheet>
  );
}

const shortDate = (iso, lang) => {
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return '';
  return lang === 'en'
    ? time.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : `${time.getFullYear()}/${time.getMonth() + 1}/${time.getDate()}`;
};

/** The passkeys bound to the admin account: list, remove, bind this device. */
export function DeviceDialog({ token, onClose }) {
  const { t, lang } = useLanguage();
  const [list, setList] = useState({ status: 'loading', devices: [] });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState(null);
  const [noteKey, setNoteKey] = useState('');

  const load = useCallback(async (signal) => {
    try {
      const data = await apiGet('/api/auth/passkey/devices', { token, signal });
      setList({ status: 'ready', devices: Array.isArray(data?.devices) ? data.devices : [] });
    } catch (error) {
      if (error?.name !== 'AbortError') setList({ status: 'error', devices: [] });
    }
  }, [token]);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const bind = async (event) => {
    event.preventDefault();
    if (busy || !name.trim()) return;
    if (!window.PublicKeyCredential) {
      setNoteKey('auth.addUnsupported');
      return;
    }
    setBusy('add');
    setNoteKey('');
    try {
      const options = await apiSend('POST', '/api/auth/passkey/register-challenge', undefined, { token, invalidate: false });
      const answer = await startRegistration({ optionsJSON: options });
      await apiSend('POST', '/api/auth/passkey/register-verify', { response: answer, device_name: name.trim() }, { token, invalidate: false });
      setName('');
      await load();
    } catch {
      setNoteKey('auth.addFailed');
    }
    setBusy('');
  };

  const remove = async (id) => {
    if (busy) return;
    setBusy('remove');
    setNoteKey('');
    try {
      await apiSend('DELETE', `/api/auth/passkey/devices/${id}`, undefined, { token, invalidate: false });
      setConfirming(null);
      await load();
    } catch {
      setNoteKey('auth.deviceDeleteFailed');
    }
    setBusy('');
  };

  return (
    <Sheet labelledBy="au-devices-title" onClose={onClose}>
      <Head id="au-devices-title" crumb={t('auth.devicesTitle')} display={t('auth.devicesDisplay')} onClose={onClose} />
      <p className="au-note">{t('auth.devicesIntro')}</p>

      {list.status === 'loading' ? <p className="au-note" role="status">{t('auth.devicesLoading')}</p> : null}
      {list.status === 'error' ? <p className="au-note" role="alert">{t('auth.devicesFailed')}</p> : null}
      {list.status === 'ready' && list.devices.length === 0 ? <p className="au-note">{t('auth.devicesNone')}</p> : null}
      {list.devices.length > 0 ? (
        <ul className="au-devices">
          {list.devices.map((device) => (
            <li key={device.id}>
              <p>
                <b>{device.device_name}</b>
                <span className="cr-mono">{t('auth.deviceAdded', { date: shortDate(device.created_at, lang) })}</span>
              </p>
              {confirming === device.id ? (
                <span className="au-confirm">
                  <button type="button" className="au-chip" data-danger="" disabled={busy === 'remove'} onClick={() => remove(device.id)}>{t('auth.deviceDeleteConfirm')}</button>
                  <button type="button" className="au-chip" disabled={busy === 'remove'} onClick={() => setConfirming(null)}>{t('auth.deviceDeleteCancel')}</button>
                </span>
              ) : (
                <button type="button" className="au-x" aria-label={t('auth.deviceDelete', { name: device.device_name })} onClick={() => setConfirming(device.id)}>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <form className="au-form" onSubmit={bind}>
        <h3 className="cr-mono">{t('auth.addTitle')}</h3>
        <div className="au-add">
          <label className="au-field">
            <span className="cr-sr">{t('auth.addLabel')}</span>
            <span className="au-input">
              <input type="text" value={name} maxLength={60} placeholder={t('auth.addPlaceholder')} autoComplete="off" onChange={(event) => setName(event.target.value)} />
            </span>
          </label>
          <button type="submit" className="au-chip" data-solid="" disabled={busy === 'add' || !name.trim()} aria-busy={busy === 'add' || undefined}>
            {busy === 'add' ? t('auth.adding') : t('auth.addButton')}
          </button>
        </div>
        <p className="au-note">{t('auth.addHint')}</p>
        {noteKey ? <p className="au-error" role="alert">{t(noteKey)}</p> : null}
      </form>
    </Sheet>
  );
}
