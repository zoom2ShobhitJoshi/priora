import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';

const MIGRATIONS = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../prisma/migrations',
);

/** An empty Postgres in memory, with every migration applied. */
export async function startDatabase(port) {
  const db = new PGlite();
  await db.waitReady;
  for (const name of fs.readdirSync(MIGRATIONS).sort()) {
    const file = path.join(MIGRATIONS, name, 'migration.sql');
    if (fs.existsSync(file)) {
      await db.exec(fs.readFileSync(file, 'utf8'));
    }
  }
  const server = new PGLiteSocketServer({
    db,
    port,
    host: '127.0.0.1',
    maxConnections: 20,
  });
  await server.start();
  return async () => {
    await server.stop();
    await db.close();
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  startDatabase(Number(process.argv[2]));
}
