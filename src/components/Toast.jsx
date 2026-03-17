export default function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="toastStack" aria-live="polite" aria-relevant="additions removals">
      {(toasts || []).map((t) => {
        const variant = t.variant || 'success'
        const isError = variant === 'error'
        return (
          <div key={t.id} className={`toast ${isError ? 'toastError' : 'toastSuccess'}`}>
            <div
              className="toastDot"
              style={{ background: isError ? 'var(--danger)' : 'var(--success)' }}
            />
            <div>
              <p className="toastTitle">{t.title}</p>
              <p className="toastMsg">{t.message}</p>
            </div>
            <button className="toastClose" onClick={() => onDismiss(t.id)} aria-label="Dismiss toast">
              ✕
            </button>
          </div>
        )
      })}
    </div>
  )
}

