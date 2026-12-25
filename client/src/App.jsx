import { Link, NavLink, Route, Routes } from 'react-router-dom';
import AddMonitorPage from './pages/AddMonitorPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import MonitorDetailsPage from './pages/MonitorDetailsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <Link className="site-name" to="/">API Drift Monitor</Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Monitors</NavLink>
          <NavLink to="/monitors/new">Add monitor</NavLink>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/monitors/new" element={<AddMonitorPage />} />
          <Route path="/monitors/:id" element={<MonitorDetailsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </>
  );
}
