// Every status has its own symbol and label, so colour is never the only signal.
export const STATUSES = {
  breaking_drift: { label: 'Breaking drift', symbol: '✕' },
  safe_drift: { label: 'Safe drift', symbol: '+' },
  error: { label: 'Check failed', symbol: '!' },
  healthy: { label: 'Healthy', symbol: '✓' },
  pending: { label: 'Pending', symbol: '…' },
};

export default function StatusBadge({ status }) {
  const { label, symbol } = STATUSES[status];
  return (
    <span className={`status status-${status}`}>
      <span className="status-symbol" aria-hidden="true">{symbol}</span>
      {label}
    </span>
  );
}
