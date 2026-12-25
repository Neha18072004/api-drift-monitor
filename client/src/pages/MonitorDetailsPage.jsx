import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { acceptBaseline, checkMonitor, deleteMonitor, updateMonitor } from '../api/monitors.js';
import { useApi } from '../api/useApi.js';
import ChangeList from '../components/ChangeList.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import HistoryTimeline from '../components/HistoryTimeline.jsx';
import MonitorForm from '../components/MonitorForm.jsx';
import Notice from '../components/Notice.jsx';
import SchemaTree from '../components/SchemaTree.jsx';
import StatusBadge, { STATUSES } from '../components/StatusBadge.jsx';
import { formatDateTime, pluralize } from '../format.js';

export default function MonitorDetailsPage() {
  const { id } = useParams();
  // The key gives each monitor fresh state instead of briefly showing the previous one.
  return <MonitorDetails key={id} id={id} />;
}

function MonitorDetails({ id }) {
  const navigate = useNavigate();
  const [historyPage, setHistoryPage] = useState(1);
  const { data: monitor, error, reload } = useApi(`/monitors/${id}`);
  const history = useApi(`/monitors/${id}/checks?page=${historyPage}&limit=10`);

  const [busyAction, setBusyAction] = useState(null);
  const [message, setMessage] = useState(null);
  const [dialog, setDialog] = useState(null); // 'accept', 'delete' or null
  const [isEditing, setIsEditing] = useState(false);

  // Runs one action at a time and shows its result. `action` returns the success text.
  async function perform(name, action) {
    if (busyAction) return;
    setDialog(null);
    setMessage(null);
    setBusyAction(name);
    try {
      setMessage({ kind: 'info', text: await action() });
    } catch (err) {
      const reason = err.details?.reason;
      setMessage({ kind: 'error', text: reason ? `${err.message}: ${reason}` : err.message });
    }
    setBusyAction(null);
    reload();
    history.reload();
  }

  const handleCheck = () =>
    perform('check', async () => {
      const result = await checkMonitor(id);
      setHistoryPage(1);
      return `Check finished: ${STATUSES[result.monitor.status].label}`;
    });

  const handleAccept = () =>
    perform('accept', async () => {
      await acceptBaseline(id);
      setHistoryPage(1);
      return 'The current structure is now the baseline.';
    });

  const handlePause = () =>
    perform('pause', async () => {
      const updated = await updateMonitor(id, { isActive: !monitor.isActive });
      return updated.isActive ? 'Scheduled checks resumed.' : 'Scheduled checks paused.';
    });

  async function handleDelete() {
    setDialog(null);
    try {
      await deleteMonitor(id);
      navigate('/');
    } catch (err) {
      setMessage({ kind: 'error', text: err.message });
    }
  }

  async function handleEdit(values) {
    await updateMonitor(id, values);
    setIsEditing(false);
    setMessage({ kind: 'info', text: 'Changes saved.' });
    reload();
  }

  if (!monitor) {
    return error ? <LoadFailure error={error} onRetry={reload} /> : <p role="status">Loading monitor…</p>;
  }

  return (
    <>
      <title>{`${monitor.name} · API Drift Monitor`}</title>
      <Link to="/">All monitors</Link>
      <div className="details-heading">
        <h1>{monitor.name}</h1>
        <StatusBadge status={monitor.status} />
        {!monitor.isActive && <span className="tag">Paused</span>}
      </div>
      <p className="url">{monitor.url}</p>
      <p className="muted">
        Checked every {pluralize(monitor.intervalMinutes, 'minute')}.{' '}
        {monitor.lastCheckedAt
          ? `Last check: ${formatDateTime(monitor.lastCheckedAt)}.`
          : 'Not checked yet.'}
      </p>

      <div className="button-row">
        <button type="button" className="primary" aria-disabled={busyAction !== null} onClick={handleCheck}>
          {busyAction === 'check' ? 'Checking…' : 'Check now'}
        </button>
        <button type="button" aria-disabled={busyAction !== null} onClick={handlePause}>
          {monitor.isActive ? 'Pause' : 'Resume'}
        </button>
        <button type="button" aria-expanded={isEditing} onClick={() => setIsEditing(!isEditing)}>
          Edit
        </button>
        {monitor.baselineSchema && (
          <button type="button" aria-disabled={busyAction !== null} onClick={() => !busyAction && setDialog('accept')}>
            {busyAction === 'accept' ? 'Accepting…' : 'Accept as baseline'}
          </button>
        )}
        <button type="button" className="danger" onClick={() => setDialog('delete')}>Delete</button>
      </div>

      {error && <Notice kind="error">{error.message}</Notice>}
      {message && <Notice kind={message.kind}>{message.text}</Notice>}

      {isEditing && (
        <section className="narrow" aria-label="Edit monitor">
          <MonitorForm
            initialValues={{ name: monitor.name, intervalMinutes: String(monitor.intervalMinutes) }}
            submitLabel="Save changes"
            onSubmit={handleEdit}
            onCancel={() => setIsEditing(false)}
          />
        </section>
      )}

      <section aria-labelledby="changes-heading">
        <h2 id="changes-heading">Current changes</h2>
        <CurrentChanges monitor={monitor} />
      </section>

      <div className="details-columns">
        <section aria-labelledby="history-heading">
          <h2 id="history-heading">History</h2>
          {history.error && <Notice kind="error">{history.error.message}</Notice>}
          {!history.data && !history.error && <p role="status">Loading history…</p>}
          {history.data && <HistoryTimeline history={history.data} onPageChange={setHistoryPage} />}
        </section>
        <section aria-labelledby="baseline-heading">
          <h2 id="baseline-heading">Baseline structure</h2>
          {monitor.baselineSchema ? (
            <SchemaTree schema={monitor.baselineSchema} />
          ) : (
            <p className="muted">The first successful check will save the baseline.</p>
          )}
        </section>
      </div>

      {dialog === 'accept' && (
        <ConfirmDialog
          title="Replace the baseline?"
          confirmLabel="Replace baseline"
          onConfirm={handleAccept}
          onCancel={() => setDialog(null)}
        >
          This fetches the API now and saves its structure as the new baseline. The old baseline
          cannot be restored.
        </ConfirmDialog>
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`Delete ${monitor.name}?`}
          confirmLabel="Delete monitor"
          onConfirm={handleDelete}
          onCancel={() => setDialog(null)}
        >
          This also deletes its baseline and check history. It cannot be undone.
        </ConfirmDialog>
      )}
    </>
  );
}

function CurrentChanges({ monitor }) {
  const { baselineSchema, currentChanges, lastError, status } = monitor;
  const hasChanges = currentChanges.length > 0;

  return (
    <>
      {status === 'error' && (
        <Notice kind="error">
          The last check failed: {lastError}.
          {baselineSchema && ' The result below is from the last successful check.'}
        </Notice>
      )}
      {hasChanges && <ChangeList changes={currentChanges} />}
      {!hasChanges && (
        <p className="muted">
          {baselineSchema
            ? 'The structure matches the baseline.'
            : 'There is nothing to compare until a baseline is saved.'}
        </p>
      )}
    </>
  );
}

function LoadFailure({ error, onRetry }) {
  const isMissing = error.status === 404 || error.status === 400;
  return (
    <>
      <title>Monitor unavailable · API Drift Monitor</title>
      <h1>{isMissing ? 'Monitor not found' : 'Could not load this monitor'}</h1>
      {!isMissing && (
        <Notice kind="error" action={<button type="button" onClick={onRetry}>Try again</button>}>
          {error.message}
        </Notice>
      )}
      <p><Link to="/">Back to monitors</Link></p>
    </>
  );
}
