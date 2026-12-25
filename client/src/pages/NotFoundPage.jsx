import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <>
      <title>Page not found · API Drift Monitor</title>
      <h1>Page not found</h1>
      <p><Link to="/">Back to monitors</Link></p>
    </>
  );
}
