import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { checkMonitor } from '../api/monitors.js';
import { useApi } from '../api/useApi.js';
import MonitorRow from '../components/MonitorRow.jsx';
import Notice from '../components/Notice.jsx';
import StatusFilter from '../components/StatusFilter.jsx';
import { STATUSES } from '../components/StatusBadge.jsx';

export default function DashboardPage() {
  // Filters live in the page URL, so they survive a reload and the back button.
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') ?? '';
  const status = searchParams.get('status') ?? '';

  const stats = useApi('/stats');
  const monitors = useApi(`/monitors?${new URLSearchParams({ search, status })}`);
  const [checkingIds, setCheckingIds] = useState([]);
  const [message, setMessage] = useState(null);

  function setFilter(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    setSearchParams(next, { replace: true });
  }

  function reload() {
    stats.reload();
    monitors.reload();
  }

  async function handleCheck({ _id: id, name }) {
    setCheckingIds((ids) => [...ids, id]);
    setMessage(null);
    try {
      const { monitor } = await checkMonitor(id);
      setMessage({ kind: 'info', text: `${name}: ${STATUSES[monitor.status].label}` });
    } catch (error) {
      setMessage({ kind: 'error', text: `${name}: ${error.message}` });
    }
    setCheckingIds((ids) => ids.filter((other) => other !== id));
    reload();
  }

  const loadError = monitors.error ?? stats.error;
  const hasFilter = Boolean(search || status);

  return (
    <>
      <title>Monitors · API Drift Monitor</title>
      <div className="page-heading">
        <h1>Monitors</h1>
        <Link className="button primary" to="/monitors/new">Add monitor</Link>
      </div>

      <StatusFilter stats={stats.data} selected={status} onSelect={(s) => setFilter('status', s)} />

      <div className="search">
        <label htmlFor="search">Search by name or URL</label>
        <input
          id="search"
          type="search"
          value={search}
          onChange={(event) => setFilter('search', event.target.value)}
        />
      </div>

      {loadError && (
        <Notice kind="error" action={<button type="button" onClick={reload}>Try again</button>}>
          {loadError.message}
        </Notice>
      )}
      {message && <Notice kind={message.kind}>{message.text}</Notice>}

      {!monitors.data && !monitors.error && <p role="status">Loading monitors…</p>}
      {monitors.data?.length === 0 && <EmptyList hasFilter={hasFilter} />}
      {monitors.data?.length > 0 && (
        <ul className="monitor-list">
          {monitors.data.map((monitor) => (
            <MonitorRow
              key={monitor._id}
              monitor={monitor}
              isChecking={checkingIds.includes(monitor._id)}
              onCheck={() => handleCheck(monitor)}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function EmptyList({ hasFilter }) {
  if (hasFilter) {
    return (
      <div className="empty">
        <p>No monitors match these filters.</p>
        <Link to="/">Clear filters</Link>
      </div>
    );
  }
  return (
    <div className="empty">
      <p>Nothing is being monitored yet. Add an API to save its structure and watch for changes.</p>
      <Link to="/monitors/new">Add your first monitor</Link>
    </div>
  );
}
