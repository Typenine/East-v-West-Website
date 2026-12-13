import { NextResponse } from 'next/server';
import type { TradeValue } from '@/lib/types/trade-analyzer';
import { getObjectText } from '@/server/storage/r2';

const KTC_R2_KEY = 'trade-analyzer/ktc.json';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// --- Types ---

interface FantasyCalcPlayer {
  player: {
    id: number;
    name: string;
    sleeperId?: string;
    position?: string;
    maybeTeam?: string;
    maybeAge?: number;
  };
  value: number;
  overallRank: number;
  positionRank: number;
  trend30Day?: number;
}

interface KTCPlayer {
  playerName: string;
  position: string;
  team: string;
  age?: number;
  value: number; // superflex value (from KTC's window.playersArray via scripts/refresh-ktc.ts)
}

export type { TradeValue };

// --- Cache ---

interface ValueSources {
  fantasyCalc: boolean;
  keepTradeCut: boolean;
  fcCount: number;
  ktcCount: number;
  ktcMatched: number;
  ktcMatchRate: number;
  ktcUpdatedAt: string | null;
}
let cache: { ts: number; data: Record<string, TradeValue>; sources: ValueSources } | null = null; // bump to bust: v9
const CACHE_TTL = 6 * 60 * 60 * 1000; // 6 hours

// --- Fetchers ---

async function fetchFantasyCalc(): Promise<FantasyCalcPlayer[]> {
  const url = 'https://api.fantasycalc.com/values/current?isDynasty=true&numQbs=2&numTeams=12&ppr=0.5';
  const res = await fetch(url, {
    headers: { 'User-Agent': 'EastVWest/1.0' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`FantasyCalc ${res.status}`);
  return res.json();
}

// KTC is imported through the existing admin upload. Reading a snapshot must
// never fetch HTML or overwrite stored rankings, including on cold starts.
async function fetchKTC(): Promise<{ players: KTCPlayer[]; updatedAt: string | null }> {
  const raw = await getObjectText({ key: KTC_R2_KEY });
  if (!raw) return { players: [], updatedAt: null };
  const stored = JSON.parse(raw) as { players?: KTCPlayer[]; updatedAt?: string };
  const timestamp = Date.parse(stored?.updatedAt ?? '');
  return {
    players: Array.isArray(stored?.players)
      ? stored.players.filter(p => typeof p?.playerName === 'string' && p.playerName.trim() && Number.isFinite(p.value))
      : [],
    updatedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null,
  };
}

// --- Helpers ---

/** Normalize a player name for fuzzy matching across sources.
 *  Strips punctuation and common generational suffixes (Jr/Sr/II–IV) so that
 *  e.g. "Travis Etienne Jr." (FC) matches "Travis Etienne" (KTC). */
function normalizeName(name: string): string {
  // Raw rankings HTML can contain encoded apostrophes; stored browser
  // snapshots can contain decoded or typographic versions of the same name.
  const key = name
    .replace(/&(?:apos|rsquo|lsquo|#0*39|#x0*27|#0*821[67]|#x0*201[89]);/gi, "'")
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '')
    .replace(/[^a-z0-9]/g, '');

  // Explicit aliases for verified differences between FC and KTC labels.
  if (key === 'chigokonkwo') return 'chigoziemokonkwo';
  if (key === 'kennygainwell') return 'kennethgainwell';
  return key;
}
// --- Standardized draft pick system ---

const PICK_ROUNDS = [1, 2, 3, 4];
const PICK_TIERS = ['Early', 'Mid', 'Late'] as const;
type PickTier = typeof PICK_TIERS[number];

const ORDINAL: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th' };

// The 2026 East v. West rookie draft is complete, so 2026 picks are spent assets.
// Advance this after each future league draft completes.
const FIRST_TRADABLE_PICK_YEAR = 2027;

function extractPickYear(name: string): string | null {
  return name.match(/\b(\d{4})\b/)?.[1] ?? null;
}

function isTradablePickName(name: string): boolean {
  const year = extractPickYear(name);
  return year === null || parseInt(year, 10) >= FIRST_TRADABLE_PICK_YEAR;
}

function standardPickKey(year: string, round: number, tier: string): string {
  return `PICK_${year}_${round}_${tier.toUpperCase()}`;
}

function standardPickName(year: string, round: number, tier: string): string {
  // The short-year suffix survives the suggestion strip's compact label formatting.
  return `${year} ${tier} ${ORDINAL[round] || `${round}th`} · '${year.slice(-2)}`;
}

function isPick(name: string): boolean {
  const lower = name.toLowerCase().trim();
  // Must start with a 4-digit year to be a pick — avoids matching "George Pickens", "Kenny Pickett", etc.
  return /^\d{4}\s+(early|mid|late)?\s*\d\w{0,2}/i.test(lower)
    || /^\d{4}\s+(early|mid|late)?\s*round/i.test(lower)
    || /^\d{4}\s+pick/i.test(lower);
}

/** Map a tier-specific raw pick name from FC/KTC to a standardized key.
 * Generic round picks such as "2027 1st" deliberately return null. */
function pickKey(name: string): string | null {
  const lower = name.toLowerCase().trim();

  // Extract year
  const yearMatch = lower.match(/(\d{4})/);
  if (!yearMatch) return null;
  const year = yearMatch[1];

  // Extract round number
  let round: number | null = null;
  const roundMatch = lower.match(/(\d)\s*(st|nd|rd|th)/i);
  if (roundMatch) round = parseInt(roundMatch[1]);
  if (!round) {
    const roundWord = lower.match(/round\s*(\d)/i);
    if (roundWord) round = parseInt(roundWord[1]);
  }
  if (!round) return null;

  // Require an explicit tier. Generic FC round values are handled separately.
  const tierMatch = lower.match(/\b(early|mid|late)\b/i);
  if (!tierMatch) return null;
  const tier = `${tierMatch[1][0].toUpperCase()}${tierMatch[1].slice(1).toLowerCase()}`;

  return standardPickKey(year, round, tier);
}

/** Parse a numbered pick like "2026 1.08" or "2026 Pick 1.08" → { year, round, slot }. */
function parseNumberedPick(name: string): { year: string; round: number; slot: number } | null {
  const yearMatch = name.match(/(\d{4})/);
  if (!yearMatch) return null;
  const year = yearMatch[1];
  // Match R.SS pattern — e.g. "1.08", "2.05"
  const slotMatch = name.match(/\b(\d)\.(\d{1,2})\b/);
  if (!slotMatch) return null;
  const round = parseInt(slotMatch[1]);
  const slot = parseInt(slotMatch[2]);
  if (round < 1 || round > 4 || slot < 1 || slot > 12) return null;
  return { year, round, slot };
}

/** Parse a generic FantasyCalc pick like "2027 1st" or "2027 Round 1".
 * These are round-level baselines, not Mid-tier picks. */
function parseGenericRoundPick(name: string): { year: string; round: number } | null {
  if (parseNumberedPick(name) || /\b(early|mid|late)\b/i.test(name)) return null;

  const yearMatch = name.match(/(\d{4})/);
  if (!yearMatch) return null;

  const ordinalMatch = name.match(/\b(\d)\s*(st|nd|rd|th)\b/i);
  const roundWordMatch = name.match(/\bround\s*(\d)\b/i);
  const round = ordinalMatch ? parseInt(ordinalMatch[1]) : roundWordMatch ? parseInt(roundWordMatch[1]) : null;
  if (!round || round < 1 || round > 4) return null;

  return { year: yearMatch[1], round };
}

// Slot ranges per tier in a 12-team league
const TIER_SLOTS: Record<PickTier, [number, number]> = {
  Early: [1, 4],
  Mid: [5, 8],
  Late: [9, 12],
};

/** Generate a stable deterministic key for a numbered slot pick like "2026 1.06" → "PICK_2026_1_06". */
function numberedPickKey(year: string, round: number, slot: number): string {
  return `PICK_${year}_${round}_${String(slot).padStart(2, '0')}`;
}

/** Map a numbered pick slot (1-12) to its tier. KTC only prices picks by tier, so a numbered
 *  slot pick ("2026 1.06") borrows the KTC value of its tier ("2026 Mid 1st"). */
function slotToTier(slot: number): PickTier {
  for (const tier of PICK_TIERS) {
    const [min, max] = TIER_SLOTS[tier];
    if (slot >= min && slot <= max) return tier;
  }
  return 'Late';
}

function averageTierSlots(slotData: { slot: number; value: number }[], tier: PickTier): number | null {
  const [minSlot, maxSlot] = TIER_SLOTS[tier];
  const tierPicks = slotData.filter((p) => p.slot >= minSlot && p.slot <= maxSlot);
  return tierPicks.length > 0
    ? Math.round(tierPicks.reduce((sum, p) => sum + p.value, 0) / tierPicks.length)
    : null;
}

/** Build one FantasyCalc tier curve per round from the newest complete set of numbered picks.
 * Generic future-round values closely track the Mid tier, so Early/Late values use the same
 * relative curve as the newest 1.01-1.12 data rather than being left null. */
function buildFantasyCalcTierProfiles(
  numberedPicks: Map<string, { slot: number; value: number }[]>,
): Map<number, Record<PickTier, number>> {
  const profiles = new Map<number, Record<PickTier, number>>();

  for (const round of PICK_ROUNDS) {
    const candidates = Array.from(numberedPicks.entries())
      .map(([key, slots]) => {
        const match = key.match(/^(\d{4})_(\d)$/);
        return match ? { year: parseInt(match[1]), round: parseInt(match[2]), slots } : null;
      })
      .filter((candidate): candidate is { year: number; round: number; slots: { slot: number; value: number }[] } =>
        candidate !== null && candidate.round === round)
      .sort((a, b) => b.year - a.year);

    for (const candidate of candidates) {
      const early = averageTierSlots(candidate.slots, 'Early');
      const mid = averageTierSlots(candidate.slots, 'Mid');
      const late = averageTierSlots(candidate.slots, 'Late');
      if (early === null || mid === null || late === null || mid <= 0) continue;

      profiles.set(round, {
        Early: early / mid,
        Mid: 1,
        Late: late / mid,
      });
      break;
    }
  }

  return profiles;
}

/** After merging source data, ensure we have a complete set of standard picks.
 *  Numbered FC picks are averaged into Early (1-4), Mid (5-8), and Late (9-12).
 *  When a future year only has a generic FC round value, the newest numbered-pick curve
 *  projects Early and Late values around that round-level Mid baseline. */
function ensureStandardPicks(
  result: Record<string, TradeValue>,
  numberedPicks: Map<string, { slot: number; value: number }[]>,
  genericRoundPicks: Map<string, number>,
  ktcByPickKey: Map<string, number>,
): void {
  // Default pick values used only when no source data exists at all
  const defaultRoundValues: Record<number, Record<PickTier, number>> = {
    1: { Early: 7800, Mid: 7000, Late: 5500 },
    2: { Early: 4200, Mid: 3500, Late: 2800 },
    3: { Early: 2200, Mid: 1800, Late: 1400 },
    4: { Early: 1000, Mid: 700, Late: 400 },
  };
  const currentYear = new Date().getFullYear();
  const firstPickYear = Math.max(currentYear, FIRST_TRADABLE_PICK_YEAR);
  const PICK_YEARS = Array.from({ length: 5 }, (_, i) => String(firstPickYear + i));
  const tierProfiles = buildFantasyCalcTierProfiles(numberedPicks);

  let rank = Object.keys(result).length + 1;

  for (const year of PICK_YEARS) {
    const yearDelta = Math.max(0, parseInt(year) - currentYear);
    const discount = Math.pow(0.85, yearDelta);

    for (const round of PICK_ROUNDS) {
      const slotData = numberedPicks.get(`${year}_${round}`) ?? [];
      const genericFcValue = genericRoundPicks.get(`${year}_${round}`) ?? null;
      const profile = tierProfiles.get(round);

      for (const tier of PICK_TIERS) {
        const key = standardPickKey(year, round, tier);
        const existing = result[key];
        const ktcVal = ktcByPickKey.get(key) ?? null;
        const directFcValue = averageTierSlots(slotData, tier);
        const projectedFcValue = genericFcValue !== null
          ? Math.round(genericFcValue * (profile?.[tier]
            ?? (defaultRoundValues[round][tier] / defaultRoundValues[round].Mid)))
          : null;
        const fcDerived = directFcValue ?? existing?.fcValue ?? projectedFcValue;

        let value: number;
        if (fcDerived !== null && ktcVal !== null) value = Math.round((fcDerived + ktcVal) / 2);
        else if (ktcVal !== null) value = ktcVal;
        else if (fcDerived !== null) value = fcDerived;
        else value = Math.round((defaultRoundValues[round]?.[tier] ?? 500) * discount);

        result[key] = {
          name: standardPickName(year, round, tier),
          sleeperId: key,
          position: 'PICK',
          team: '',
          value,
          fcValue: fcDerived,
          ktcValue: ktcVal,
          rank: existing?.rank ?? rank++,
          trend: existing?.trend ?? 0,
          isPick: true,
        };
      }

      // Never expose an inverted tier order even if an upstream source briefly publishes bad data.
      const early = result[standardPickKey(year, round, 'Early')];
      const mid = result[standardPickKey(year, round, 'Mid')];
      const late = result[standardPickKey(year, round, 'Late')];
      if (early.value < mid.value) {
        console.warn(`[trade-analyzer] Corrected inverted ${year} ${ORDINAL[round]} values: Early ${early.value} < Mid ${mid.value}`);
        early.value = mid.value;
      }
      if (late.value > mid.value) {
        console.warn(`[trade-analyzer] Corrected inverted ${year} ${ORDINAL[round]} values: Late ${late.value} > Mid ${mid.value}`);
        late.value = mid.value;
      }
    }
  }
}

/**
 * Add exact slot scenarios for the next tradeable draft year.
 * These are hypothetical analyzer assets, not claims about actual draft order.
 * Each four-pick tier is spread around its live Early/Mid/Late anchor while preserving
 * a descending 1.01 -> 1.12 curve and keeping the tier average at the source value.
 */
function ensureHypotheticalNumberedPicks(result: Record<string, TradeValue>): void {
  const year = String(Math.max(new Date().getFullYear(), FIRST_TRADABLE_PICK_YEAR));
  const offsets = [0.30, 0.10, -0.10, -0.30];
  let rank = Math.max(0, ...Object.values(result).map((v) => v.rank || 0)) + 1;

  const exactSlotValue = (earlyRaw: number, midRaw: number, lateRaw: number, slot: number): number => {
    const early = Math.max(earlyRaw, midRaw);
    const mid = midRaw;
    const late = Math.min(lateRaw, midRaw);
    const earlyGap = Math.max(0, early - mid);
    const lateGap = Math.max(0, mid - late);

    if (slot <= 4) return Math.round(early + earlyGap * offsets[slot - 1]);
    if (slot <= 8) {
      const spread = Math.min(earlyGap, lateGap) || Math.max(earlyGap, lateGap);
      return Math.round(mid + spread * offsets[slot - 5]);
    }
    return Math.round(late + lateGap * offsets[slot - 9]);
  };

  for (const round of PICK_ROUNDS) {
    const early = result[standardPickKey(year, round, 'Early')];
    const mid = result[standardPickKey(year, round, 'Mid')];
    const late = result[standardPickKey(year, round, 'Late')];
    if (!early || !mid || !late) continue;

    for (let slot = 1; slot <= 12; slot++) {
      const key = numberedPickKey(year, round, slot);
      if (result[key]) continue;

      const value = exactSlotValue(early.value, mid.value, late.value, slot);
      const fcValue = early.fcValue !== null && mid.fcValue !== null && late.fcValue !== null
        ? exactSlotValue(early.fcValue, mid.fcValue, late.fcValue, slot)
        : null;
      const ktcValue = early.ktcValue !== null && mid.ktcValue !== null && late.ktcValue !== null
        ? exactSlotValue(early.ktcValue, mid.ktcValue, late.ktcValue, slot)
        : null;

      result[key] = {
        name: `${year} ${round}.${String(slot).padStart(2, '0')}`,
        sleeperId: key,
        position: 'PICK',
        team: '',
        value,
        fcValue,
        ktcValue,
        rank: rank++,
        trend: 0,
        isPick: true,
      };
    }
  }
}

// --- Merge logic ---

interface MergeStats { playerCount: number; ktcMatched: number }

function mergeValues(fc: FantasyCalcPlayer[], ktc: KTCPlayer[]): { values: Record<string, TradeValue>; stats: MergeStats } {
  const result: Record<string, TradeValue> = {};

  // Both FC and KTC already use a 0-10000 native scale — use raw values directly.
  // Normalizing them independently would collapse both to identical numbers.
  // Players are matched by normalized name. KTC picks come in two shapes:
  //  - numbered slot picks ("2026 Pick 1.01") → matched 1:1 with FC's slot picks
  //  - tier picks ("2026 Mid 1st") → matched to our standardized tier keys
  const ktcByName = new Map<string, number>();
  const ktcByPickKey = new Map<string, number>();
  const ktcBySlot = new Map<string, number>(); // "YYYY_R_SS" → value
  for (const p of ktc) {
    if (isPick(p.playerName)) {
      if (!isTradablePickName(p.playerName)) continue;
      const num = parseNumberedPick(p.playerName);
      if (num) {
        const slotKey = `${num.year}_${num.round}_${num.slot}`;
        if (!ktcBySlot.has(slotKey)) ktcBySlot.set(slotKey, p.value);
      } else {
        const pk = pickKey(p.playerName);
        if (pk && !ktcByPickKey.has(pk)) ktcByPickKey.set(pk, p.value);
      }
    } else {
      ktcByName.set(normalizeName(p.playerName), p.value);
    }
  }

  // Collect numbered picks for tier averaging and generic future rounds for tier projection.
  const numberedPicks = new Map<string, { slot: number; value: number }[]>();
  const genericRoundPicks = new Map<string, number>();

  let playerCount = 0;
  let ktcMatched = 0;

  // FC is the primary source — Sleeper IDs come from FC
  for (let i = 0; i < fc.length; i++) {
    const p = fc[i];
    const name = p.player.name || '';
    const pick = isPick(name);
    if (pick && !isTradablePickName(name)) continue;
    const numbered = pick ? parseNumberedPick(name) : null;
    const genericRound = pick && !numbered ? parseGenericRoundPick(name) : null;
    const tierPickKey = pick && !numbered && !genericRound ? pickKey(name) : null;
    const fcVal = p.value; // raw FC value, 0-10000 scale

    // A generic value such as "2027 1st" is a round baseline, not a Mid-tier asset.
    if (genericRound) {
      genericRoundPicks.set(`${genericRound.year}_${genericRound.round}`, fcVal);
      continue;
    }

    // Ignore unrecognized pick labels instead of leaking them into the selector as fc_pick_* rows.
    if (pick && !numbered && !tierPickKey) continue;

    const key = pick
      ? (numbered ? numberedPickKey(numbered.year, numbered.round, numbered.slot) : tierPickKey!)
      : (p.player.sleeperId || `fc_${p.player.id}`);

    // Resolve the KTC value for this FC entry:
    //  - players: by normalized name
    //  - numbered slot picks: exact KTC slot value, else fall back to the tier's KTC value
    //  - explicit tier picks: by standardized tier key
    let ktcVal: number | null;
    if (!pick) {
      ktcVal = ktcByName.get(normalizeName(name)) ?? null;
    } else if (numbered) {
      ktcVal = ktcBySlot.get(`${numbered.year}_${numbered.round}_${numbered.slot}`)
        ?? ktcByPickKey.get(standardPickKey(numbered.year, numbered.round, slotToTier(numbered.slot)))
        ?? null;
    } else {
      ktcVal = ktcByPickKey.get(tierPickKey!) ?? null;
    }
    const avgValue = ktcVal !== null ? Math.round((fcVal + ktcVal) / 2) : fcVal;

    if (!pick) {
      playerCount++;
      if (ktcVal !== null) ktcMatched++;
    }

    result[key] = {
      name,
      sleeperId: key,
      position: p.player.position || (pick ? 'PICK' : ''),
      team: p.player.maybeTeam || '',
      age: p.player.maybeAge,
      value: avgValue,
      fcValue: fcVal,
      ktcValue: ktcVal,
      rank: p.overallRank,
      trend: p.trend30Day || 0,
      isPick: pick,
    };

    // If this is a numbered pick (R.SS format), collect its pure FC value for tier averaging.
    if (numbered) {
      const mapKey = `${numbered.year}_${numbered.round}`;
      if (!numberedPicks.has(mapKey)) numberedPicks.set(mapKey, []);
      numberedPicks.get(mapKey)!.push({ slot: numbered.slot, value: fcVal });
    }
  }

  // Ensure a complete set of standardized picks with consistent FC treatment for every tier,
  // then restore exact-slot hypotheticals for the next draft year.
  ensureStandardPicks(result, numberedPicks, genericRoundPicks, ktcByPickKey);
  ensureHypotheticalNumberedPicks(result);

  // Final safety net: spent draft picks should never leak into the analyzer from an upstream source.
  for (const [key, value] of Object.entries(result)) {
    if (value.isPick && !isTradablePickName(value.name)) delete result[key];
  }

  return { values: result, stats: { playerCount, ktcMatched } };
}

// --- Route Handler ---

export async function GET() {
  // Return cached if fresh
  if (cache && Date.now() - cache.ts < CACHE_TTL) {
    return NextResponse.json({ values: cache.data, cached: true, sources: cache.sources, count: Object.keys(cache.data).length, updatedAt: new Date(cache.ts).toISOString() });
  }

  let fc: FantasyCalcPlayer[] = [];
  let ktc: KTCPlayer[] = [];
  let fcOk = false;
  let ktcOk = false;

  const [fcResult, ktcResult] = await Promise.allSettled([fetchFantasyCalc(), fetchKTC()]);

  if (fcResult.status === 'fulfilled') {
    fc = fcResult.value;
    fcOk = fc.length > 0;
    if (!fcOk) console.error('[trade-analyzer] FantasyCalc fetch returned 0 players');
  } else {
    console.error('[trade-analyzer] FantasyCalc fetch failed:', fcResult.reason);
  }

  if (ktcResult.status === 'fulfilled') {
    ktc = ktcResult.value.players;
    ktcOk = ktc.length > 0;
    if (!ktcOk) console.warn('[trade-analyzer] No saved KTC values available');
  } else {
    console.error('[trade-analyzer] KTC fetch failed:', ktcResult.reason);
  }

  // FantasyCalc supplies the player IDs for the merged set. Never cache an empty board.
  if (!fcOk) {
    // If we have stale cache, return it
    if (cache) {
      return NextResponse.json({ values: cache.data, cached: true, stale: true, sources: cache.sources, updatedAt: new Date(cache.ts).toISOString() });
    }
    return NextResponse.json({ error: 'FantasyCalc values unavailable' }, { status: 502 });
  }

  const { values: merged, stats } = mergeValues(fc, ktc);

  const ktcMatchRate = stats.playerCount > 0 ? Math.round((stats.ktcMatched / stats.playerCount) * 100) : 0;
  const sources: ValueSources = {
    fantasyCalc: fcOk,
    keepTradeCut: ktcOk,
    fcCount: fc.length,
    ktcCount: ktc.length,
    ktcUpdatedAt: ktcResult.status === 'fulfilled' ? ktcResult.value.updatedAt : null,
    ktcMatched: stats.ktcMatched,
    ktcMatchRate,
  };
  if (ktcOk) {
    console.log(`[trade-analyzer] FC↔KTC name match: ${stats.ktcMatched}/${stats.playerCount} players (${ktcMatchRate}%)`);
  }
  cache = { ts: Date.now(), data: merged, sources };

  return NextResponse.json({
    values: merged,
    cached: false,
    sources,
    count: Object.keys(merged).length,
    updatedAt: new Date().toISOString(),
  });
}