import { useEffect, useState } from 'preact/hooks';

export type Route = { path: string; params: Record<string, string>; query: URLSearchParams };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/overview';
  const [path, qs = ''] = raw.split('?');
  return { path: path || '/overview', params: {}, query: new URLSearchParams(qs) };
}

/** Matches a pattern like "/training/gym/:id" against a path, returning params or null. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

let current: Route = parseHash(typeof location === 'undefined' ? '' : location.hash);
const subs = new Set<(r: Route) => void>();
if (typeof window !== 'undefined') {
  addEventListener('hashchange', () => {
    current = parseHash(location.hash);
    subs.forEach((f) => f(current));
  });
}

export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    subs.add(setRoute);
    if (route !== current) setRoute(current);
    return () => { subs.delete(setRoute); };
  }, []);
  return route;
}

export function navigate(path: string, replace = false): void {
  const target = '#' + path;
  if (replace) history.replaceState(null, '', target);
  else location.hash = path;
  if (replace) dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo(0, 0);
}
