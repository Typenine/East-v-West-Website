import { describe, expect, it } from 'vitest';
import { getPlayoffTeamsForSeason } from '@/lib/constants/league';

describe('league playoff format', () => {
  it('preserves the historical eight-team format', () => {
    for (const year of [2023, 2024, 2025]) expect(getPlayoffTeamsForSeason(year)).toBe(8);
  });

  it('uses seven playoff teams for the current and future format', () => {
    expect(getPlayoffTeamsForSeason()).toBe(7);
    expect(getPlayoffTeamsForSeason('2026')).toBe(7);
    expect(getPlayoffTeamsForSeason('2027')).toBe(7);
    const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
    const cutoff = getPlayoffTeamsForSeason();
    expect(seeds.filter(seed => seed <= cutoff)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(seeds.filter(seed => seed > cutoff)).toEqual([8, 9, 10, 11, 12]);
  });
});
