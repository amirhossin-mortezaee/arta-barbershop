/**
 * Resolves a public asset path against Vite's configured base URL.
 * Works both at the domain root ("/") and under a sub-path such as
 * GitHub Pages ("/arta-barbershop/").
 */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}
