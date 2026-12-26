const PUBLIC_PATHS = [
  '/login',
  '/about',
  '/privacy',
  // Proves to Google who owns this address.
  '/google6ab324d7497837b8.html',
  '/api/auth',
  '/api/cron',
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
