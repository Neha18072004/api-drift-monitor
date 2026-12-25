import { useNavigate } from 'react-router-dom';
import { createMonitor } from '../api/monitors.js';
import MonitorForm from '../components/MonitorForm.jsx';

const EMPTY_FORM = { name: '', url: '', intervalMinutes: '5' };

export default function AddMonitorPage() {
  const navigate = useNavigate();

  async function handleSubmit(values) {
    const monitor = await createMonitor(values);
    navigate(`/monitors/${monitor._id}`);
  }

  return (
    <div className="narrow">
      <title>Add monitor · API Drift Monitor</title>
      <h1>Add monitor</h1>
      <p className="muted">
        The first successful check saves the response structure as the baseline.
      </p>
      <MonitorForm
        initialValues={EMPTY_FORM}
        submitLabel="Add monitor"
        onSubmit={handleSubmit}
        onCancel={() => navigate('/')}
      />
    </div>
  );
}
