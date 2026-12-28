import { useEffect, useState } from 'react';
import { loadData } from './data';

export interface JsonState<T> { data: T | null; loading: boolean; error: string | null; }

export function useJson<T = any>(names: string[]): JsonState<Record<string, T>> {
  const key = names.join(',');
  const [state, setState] = useState<JsonState<Record<string, T>>>({ data: null, loading: true, error: null });
  useEffect(() => {
    let alive = true;
    setState({ data: null, loading: true, error: null });
    Promise.all(names.map((n) => loadData<T>(n)))
      .then((arr) => {
        if (!alive) return;
        const obj: Record<string, any> = {};
        names.forEach((n, i) => { obj[n] = arr[i]; });
        setState({ data: obj, loading: false, error: null });
      })
      .catch((e) => { if (alive) setState({ data: null, loading: false, error: String(e?.message || e) }); });
    return () => { alive = false; };
  }, [key]);
  return state;
}
