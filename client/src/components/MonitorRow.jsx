import { Link } from 'react-router-dom';
import { formatDateTime, formatRelative } from '../format.js';
import StatusBadge from './StatusBadge.jsx';

export default function MonitorRow({ monitor, isChecking, onCheck }) {
  const { _id: id, name, url, status, isActive, lastCheckedAt } = monitor;

  return (
    <li className="monitor-row">
      <div className="monitor-identity">
        <Link to={`/monitors/${id}`}>{name}</Link>
        <span className="url">{url}</span>
      </div>
      <div className="monitor-status">
        <StatusBadge status={status} />
        {!isActive && <span className="tag">Paused</span>}
      </div>
      <span className="muted">
        {lastCheckedAt ? (
          <>
            Checked{' '}
            <time dateTime={lastCheckedAt} title={formatDateTime(lastCheckedAt)}>
              {formatRelative(lastCheckedAt)}
            </time>
          </>
        ) : (
          'Not checked yet'
        )}
      </span>
      {/* aria-disabled keeps keyboard focus on the button, which disabled would lose. */}
      <button
        type="button"
        aria-disabled={isChecking}
        aria-label={`Check ${name} now`}
        onClick={() => !isChecking && onCheck()}
      >
        {isChecking ? 'Checking…' : 'Check now'}
      </button>
    </li>
  );
}
