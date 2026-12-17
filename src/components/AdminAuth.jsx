import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { SESSION_REJECTED } from '../api/client.js';
import { forgetInbox } from '../api/inbox.js';
import { DeviceDialog, LoginDialog } from './admin/AuthDialogs.jsx';

const AdminContext = createContext(null);

const TOKEN_KEY = 'cinelog_admin_token';

// Read the stored admin JWT, but treat it as absent if it has expired. Persisting
// in localStorage means a token can outlive its 7-day TTL; without this check the
// UI would think it's logged in while every admin API call 403s. We only read the
// `exp` claim (no signature check — the server still verifies on every request).
function readValidToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return '';
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      localStorage.removeItem(TOKEN_KEY);
      return '';
    }
  } catch {
    // Malformed token — drop it and force a fresh login.
    localStorage.removeItem(TOKEN_KEY);
    return '';
  }
  return token;
}

export function AdminProvider({ children }) {
  // Persist the 7-day admin JWT in localStorage so login survives app/tab
  // restarts (sessionStorage is cleared on close, forcing re-login every visit).
  // The token is short-lived and server-validated, so persisting it is bounded.
  const [password, setPassword] = useState(readValidToken);
  const [isAdmin, setIsAdmin] = useState(() => !!readValidToken());
  const [showModal, setShowModal] = useState(false);
  const [showDeviceManager, setShowDeviceManager] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  const requireAuth = useCallback((action) => {
    if (isAdmin && password) {
      action(password);
      return;
    }
    setPendingAction(() => action);
    setShowModal(true);
  }, [isAdmin, password]);

  const openDeviceManager = useCallback(() => {
    if (isAdmin) setShowDeviceManager(true);
  }, [isAdmin]);

  const handleVerified = useCallback((pw) => {
    setPassword(pw);
    setIsAdmin(true);
    localStorage.setItem(TOKEN_KEY, pw);
    setShowModal(false);
    if (pendingAction) {
      pendingAction(pw);
      setPendingAction(null);
    }
  }, [pendingAction]);

  const logout = useCallback(() => {
    setPassword('');
    setIsAdmin(false);
    forgetInbox();
    localStorage.removeItem(TOKEN_KEY);
  }, []);

  // For a session the server no longer accepts: forget it and ask for the password again.
  const reauth = useCallback(() => {
    logout();
    setPendingAction(null);
    setShowModal(true);
  }, [logout]);

  // The server refused the stored session (it expired while the app stayed open, or was
  // ended elsewhere): say so and ask again, whatever page that happened on. A refusal of
  // a token that is no longer the stored one is an old request finishing late.
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const onRejected = (event) => {
      if (!event.detail || event.detail !== localStorage.getItem(TOKEN_KEY)) return;
      setExpired(true);
      setShowDeviceManager(false);
      reauth();
    };
    window.addEventListener(SESSION_REJECTED, onRejected);
    return () => window.removeEventListener(SESSION_REJECTED, onRejected);
  }, [reauth]);

  return (
    <AdminContext.Provider value={{ isAdmin, password, requireAuth, reauth, logout, openDeviceManager }}>
      {children}
      {showModal ? (
        <LoginDialog
          expired={expired}
          onVerified={(token) => { setExpired(false); handleVerified(token); }}
          onClose={() => { setShowModal(false); setPendingAction(null); setExpired(false); }}
        />
      ) : null}
      {showDeviceManager ? <DeviceDialog token={password} onClose={() => setShowDeviceManager(false)} /> : null}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
}
