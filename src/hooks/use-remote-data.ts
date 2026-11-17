import { useCallback, useEffect, useState } from 'react';

/** Load on mount and retry on demand; ignore requests after unmount or a new refresh. */
export function useRemoteData<T>(loader: () => Promise<T>, initial: T) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void loader().then((next) => { if (active) setData(next); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loader, version]);
  const refresh = useCallback(() => { setLoading(true); setError(false); setVersion((v) => v + 1); }, []);
  return { data, setData, loading, error, refresh };
}
