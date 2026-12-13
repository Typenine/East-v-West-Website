import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getObjectText } from '@/server/storage/r2';

vi.mock('@/server/storage/r2', () => ({ getObjectText: vi.fn() }));
const savedAt = '2026-01-15T10:00:00.000Z';
const fc = [{ player: { id: 1, name: 'Josh Allen', position: 'QB', sleeperId: '4984' }, value: 9000, overallRank: 1, positionRank: 1 }];
const saved = JSON.stringify({ updatedAt: savedAt, players: [{ playerName: 'Josh Allen', value: 8800 }] });

describe('Trade values on Vercel', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(getObjectText).mockReset();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(fc)));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('keeps an older KTC snapshot and its actual date without scraping or writing', async () => {
    vi.mocked(getObjectText).mockResolvedValue(saved);
    const { GET } = await import('@/app/api/trade-analyzer/values/route');
    for (let i = 0; i < 2; i++) {
      const response = await (await GET()).json();
      expect(response.sources).toMatchObject({ keepTradeCut: true, ktcUpdatedAt: savedAt });
      expect(response.values['4984'].ktcValue).toBe(8800);
    }
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/api\.fantasycalc\.com\//), expect.anything());
    expect(getObjectText).toHaveBeenCalledTimes(1);
  });

  it.each([null, '{}', 'bad json'])('uses FantasyCalc alone if the snapshot is missing or damaged (%s)', async raw => {
    vi.mocked(getObjectText).mockResolvedValue(raw);
    const { GET } = await import('@/app/api/trade-analyzer/values/route');
    const response = await (await GET()).json();
    expect(response.sources.keepTradeCut).toBe(false);
    expect(response.values['4984'].ktcValue).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not cache an empty board on a temporary FantasyCalc outage', async () => {
    vi.mocked(getObjectText).mockResolvedValue(saved);
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
    const { GET } = await import('@/app/api/trade-analyzer/values/route');
    expect((await GET()).status).toBe(502);
    expect((await (await GET()).json()).values['4984'].ktcValue).toBe(8800);
  });
});
