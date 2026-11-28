import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Icon } from "./Icon";

/* ---------- Toast ---------- */
type ToastMsg = { text: string; err?: boolean } | null;
const ToastCtx = createContext<(text: string, err?: boolean) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg>(null);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), msg.err ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [msg]);
  const show = useCallback((text: string, err?: boolean) => setMsg({ text, err }), []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className={`toast ${msg.err ? "err" : ""}`} role="status" aria-live="polite">
          {msg.text}
        </div>
      )}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-head">
          <h2>{title}</h2>
          <button className="btn ghost icon-btn" onClick={onClose} aria-label="Tutup">
            <Icon name="tutup" />
          </button>
        </div>
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function CopyBox({ value, label }: { value: string; label: string }) {
  const toast = useToast();
  return (
    <div className="field">
      {label}
      <div className="copy-box">
        <input className="input" readOnly value={value} aria-label={label} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn secondary icon-btn"
          aria-label={`Salin ${label}`}
          onClick={() => navigator.clipboard.writeText(value).then(() => toast("Disalin ke clipboard"))}
        >
          <Icon name="salin" />
        </button>
      </div>
    </div>
  );
}

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="card" aria-busy="true" aria-label="Memuat">
      <div className="skeleton" style={{ height: 18, width: "40%" }} />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 14, width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}
