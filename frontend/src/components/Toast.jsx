// Small pop-up notifications ("toasts") for errors and confirmations.

import { useCallback, useRef, useState } from 'react';
import Icon from './Icon.jsx';

// A tiny hook that keeps the list of visible notifications.
export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (type, message) => {
      const id = nextId.current++;
      // Keep at most three on screen and drop exact repeats.
      setToasts((list) => [...list.filter((toast) => toast.message !== message).slice(-2), { id, type, message }]);
      setTimeout(() => dismiss(id), type === 'error' ? 8000 : 4000);
    },
    [dismiss],
  );

  return { toasts, notify, dismiss };
}

export default function Toasts({ toasts, onDismiss }) {
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
          <Icon name={toast.type === 'error' ? 'alert' : 'check'} size={18} />
          <p>{toast.message}</p>
          <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)}>
            <Icon name="x" size={16} />
            <span className="sr-only">Dismiss notification</span>
          </button>
        </div>
      ))}
    </div>
  );
}
