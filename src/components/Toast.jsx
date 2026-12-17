import { createContext, useContext, useState, useCallback } from 'react';
import './toast.css';

const ToastContext = createContext(null);

const SHOWN_MS = 4000;

/**
 * Short confirmations at the top of the screen: `useToast().addToast(message, type)`,
 * type 'success' | 'error' | 'info'. Each one leaves after four seconds or on a tap.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, SHOWN_MS);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="cr-toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <button key={toast.id} type="button" className="cr-toast cr-fade-in" data-type={toast.type} onClick={() => removeToast(toast.id)}>
            <i aria-hidden="true" />
            <span>{toast.message}</span>
          </button>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
