const LOCAL_PLACEHOLDER =
  'postgresql://127.0.0.1:5432/priora?schema=public';

/** Migrations need the direct Neon host. The pooler rejects advisory locks. */
export function migrationDatabaseUrl(databaseUrl: string | undefined): string {
  if (!databaseUrl) {
    return LOCAL_PLACEHOLDER;
  }
  return databaseUrl.replace('-pooler.', '.');
}
