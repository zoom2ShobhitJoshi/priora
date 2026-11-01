import {describe, expect, it} from 'vitest';
import {migrationDatabaseUrl} from '@/lib/migration-url';

describe('migrationDatabaseUrl', () => {
  it('uses a local placeholder when the app URL is missing', () => {
    expect(migrationDatabaseUrl(undefined)).toContain('127.0.0.1');
  });

  it('points migrations at the direct Neon host', () => {
    const pooled =
      'postgresql://user:pass@ep-example-pooler.c-14.us-east-1.aws.neon.tech/neondb?sslmode=require';
    expect(migrationDatabaseUrl(pooled)).toBe(
      'postgresql://user:pass@ep-example.c-14.us-east-1.aws.neon.tech/neondb?sslmode=require',
    );
  });
});
