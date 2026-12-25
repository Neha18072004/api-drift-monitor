import { useCallback, useEffect, useState } from 'react';
import { request } from './request.js';

const REFRESH_MS = 15_000;

// Loads a path, then refreshes it because the scheduler changes data on the server.
// Old data stays available during a reload and after a failed one.
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null });
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const data = await request(path, { signal: controller.signal });
        if (!controller.signal.aborted) setState({ data, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setState(({ data }) => ({ data, error }));
      }
    }

    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      controller.abort(); // stops a slow, outdated response from replacing newer data
      clearInterval(timer);
    };
  }, [path, reloadCount]);

  return { ...state, reload };
}
