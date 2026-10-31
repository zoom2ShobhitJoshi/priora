const PUBLIC_PATHS = ['/login', '/api/auth', '/api/cron'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
