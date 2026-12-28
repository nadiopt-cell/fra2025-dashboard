const cache = new Map<string, Promise<any>>();

/** Load JSON only through import.meta.env.BASE_URL (works on GitHub Pages sub-paths). */
export function loadData<T = any>(name: string): Promise<T> {
  const file = name.endsWith('.json') ? name : `${name}.json`;
  const url = `${import.meta.env.BASE_URL}data/${file}`;
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`Failed to load ${url}: ${r.status}`);
        return r.json();
      }),
    );
  }
  return cache.get(url) as Promise<T>;
}
