/** Set in GitHub, where the tests use a full Postgres server. */
export const givenUrl = process.env.TEST_DATABASE_URL;

/** Where the integration tests keep their own database on a computer. */
export const INTEGRATION_PORT = 55451;

/** These tests delete everything, so only a database on this computer will do. */
export function testDatabaseUrl(port: number): string {
  const url =
    givenUrl ??
    `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=1&pgbouncer=true`;
  const {hostname} = new URL(url);
  if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
    throw new Error('TEST_DATABASE_URL must be a database on this computer');
  }
  return url;
}
