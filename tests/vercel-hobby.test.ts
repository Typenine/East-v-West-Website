import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../vercel.json';

// https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing
// https://vercel.com/docs/functions/limitations
describe('Vercel Hobby deployment settings', () => {
  it('keeps each scheduled job to a single time on any scheduled day', () => {
    expect(config.crons.length).toBeLessThanOrEqual(100);
    for (const { path, schedule } of config.crons) {
      const [minute, hour] = schedule.trim().split(/\s+/);
      expect(minute, path).toMatch(/^\d+$/);
      expect(hour, path).toMatch(/^\d+$/);
    }
  });

  it('keeps Next.js function durations within five minutes', () => {
    for (const file of readdirSync('src/app', { recursive: true, encoding: 'utf8' })) {
      if (!/(^|[/\\])(route|page|layout)\.[jt]sx?$/.test(file)) continue;
      const source = readFileSync(join('src/app', file), 'utf8');
      const seconds = source.match(/export\s+const\s+maxDuration\s*=\s*([\d_]+)/)?.[1];
      if (seconds) expect(Number(seconds.replaceAll('_', '')), file).toBeLessThanOrEqual(300);
    }
  });
});
