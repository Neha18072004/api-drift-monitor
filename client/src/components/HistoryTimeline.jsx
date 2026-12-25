import { formatDateTime, pluralize } from '../format.js';
import ChangeList from './ChangeList.jsx';
import StatusBadge from './StatusBadge.jsx';

export default function HistoryTimeline({ history, onPageChange }) {
  const { checks, page, totalPages, total } = history;
  if (total === 0) return <p className="muted">No checks yet.</p>;

  return (
    <>
      <ol className="timeline">
        {checks.map((check) => (
          <TimelineEntry key={check._id} check={check} />
        ))}
      </ol>
      {totalPages > 1 && (
        <nav className="pagination" aria-label="History pages">
          <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            Newer
          </button>
          <span>Page {page} of {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
            Older
          </button>
        </nav>
      )}
    </>
  );
}

function TimelineEntry({ check }) {
  return (
    <li className="timeline-entry">
      <div className="timeline-summary">
        <StatusBadge status={check.result} />
        <time dateTime={check.checkedAt}>{formatDateTime(check.checkedAt)}</time>
        <span className="muted">
          {check.httpStatus ? `HTTP ${check.httpStatus}` : 'No response'}, {check.responseTimeMs} ms
        </span>
      </div>
      {check.errorMessage && <p>{check.errorMessage}</p>}
      {check.changes.length > 0 && (
        <details>
          <summary>{pluralize(check.changes.length, 'change')}</summary>
          <ChangeList changes={check.changes} />
        </details>
      )}
    </li>
  );
}
