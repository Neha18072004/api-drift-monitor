// kind is "error" or "info". Errors interrupt screen readers, other messages wait.
export default function Notice({ kind = 'info', children, action }) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <p>{children}</p>
      {action}
    </div>
  );
}
