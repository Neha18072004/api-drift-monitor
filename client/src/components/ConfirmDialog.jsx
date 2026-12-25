import { useId, useLayoutEffect, useRef } from 'react';

// The native modal dialog traps focus, closes on Escape and restores focus afterwards.
export default function ConfirmDialog({ title, children, confirmLabel, onConfirm, onCancel }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function handleEscape(event) {
    event.preventDefault();
    onCancel();
  }

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={handleEscape}>
      <h2 id={titleId}>{title}</h2>
      <p>{children}</p>
      <div className="button-row">
        <button type="button" onClick={onCancel}>Cancel</button>
        <button type="button" className="danger" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  );
}
