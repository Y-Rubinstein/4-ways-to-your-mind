// סטטיסטיקת הקהילה: פענוח התצוגה community_stats, מקוריות אמיתית ואחוזון (החלטות 13, 66).
// פונקציות טהורות — בלי רשת ובלי React.
import { FAMILIES, type FamilyId, type GroupId } from '../engine/families';
import { IDEAS, type IdeaId } from '../profile/ideas';

/** פחות מזה — לא מציגים גרפים: ההשוואה לא תהיה משמעותית. */
export const MIN_PARTICIPANTS = 10;

/** צירוף של משפחות ורעיונות, וכמה משתתפים הגיעו בדיוק אליו. בלי כינויים ובלי קוד. */
export interface Combo {
  readonly families: readonly string[];
  readonly ideas: readonly string[];
  readonly groupsCount: number;
  readonly n: number;
}

export interface CommunityStats {
  readonly total: number;
  /** כמה משתתפים מצאו כל משפחה (לפחות פתרון אחד ממנה). */
  readonly families: Readonly<Record<string, number>>;
  readonly ideas: Readonly<Record<string, number>>;
  readonly archetypes: Readonly<Record<string, number>>;
  /** 'none' — בלי פתרון בקוד. */
  readonly peakLevels: Readonly<Record<string, number>>;
  readonly groupsCounts: Readonly<Record<string, number>>;
  readonly combos: readonly Combo[];
}

function toCounts(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, n] of Object.entries(value)) {
    const num = Number(n);
    if (Number.isFinite(num) && num > 0) out[key] = num;
  }
  return out;
}

function toStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** מפענח שורה של community_stats. שורה לא תקינה — null. */
export function parseStats(raw: unknown): CommunityStats | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const total = Number(r.total);
  if (!Number.isFinite(total) || total < 0) return null;
  const combos = Array.isArray(r.combos)
    ? r.combos.flatMap((c): Combo[] => {
        if (typeof c !== 'object' || c === null) return [];
        const o = c as Record<string, unknown>;
        const n = Number(o.n);
        if (!Number.isFinite(n) || n <= 0) return [];
        return [{
          families: toStrings(o.families),
          ideas: toStrings(o.ideas),
          groupsCount: Number(o.groups_count) || 0,
          n,
        }];
      })
    : [];
  return {
    total,
    families: toCounts(r.families),
    ideas: toCounts(r.ideas),
    archetypes: toCounts(r.archetypes),
    peakLevels: toCounts(r.peak_levels),
    groupsCounts: toCounts(r.groups_counts),
    combos,
  };
}

/** חלק המשתתפים, 0–1. */
export function shareOf(count: number | undefined, total: number): number {
  if (!count || total <= 0) return 0;
  return Math.min(1, count / total);
}

/** אחוז לתצוגה: "12%", ו"פחות מ-1%" כשיש מעט מאוד. */
export function formatPercent(share: number): string {
  if (share > 0 && share < 0.005) return 'פחות מ-1%';
  return `${Math.round(share * 100)}%`;
}

function meanRarity(items: readonly string[], counts: Readonly<Record<string, number>>, total: number): number | null {
  if (items.length === 0) return null;
  return items.reduce((sum, item) => sum + (1 - shareOf(counts[item], total)), 0) / items.length;
}

/**
 * מקוריות (החלטה 66): כמה נדירים המשפחות והרעיונות של המשתמש. לכל פריט — 1 פחות חלק המשתתפים
 * שמצאו אותו; ממוצע על המשפחות, ממוצע על הרעיונות, והציון הוא הממוצע של שניהם (0–100).
 * בלי פתרונות — null.
 */
export function originalityScore(
  families: readonly string[],
  ideas: readonly string[],
  stats: CommunityStats,
): number | null {
  const f = meanRarity(families, stats.families, stats.total);
  if (f === null) return null;
  const i = meanRarity(ideas, stats.ideas, stats.total) ?? f;
  return Math.round(((f + i) / 2) * 1000) / 10;
}

/**
 * אחוזון: כמה אחוז מהמשתתפים עם פתרונות קיבלו ציון מקוריות נמוך יותר (שוויון נספר חצי).
 * בלי משתתפים להשוות — null.
 */
export function originalityPercentile(score: number, stats: CommunityStats): number | null {
  let below = 0;
  let equal = 0;
  let pool = 0;
  for (const combo of stats.combos) {
    const s = originalityScore(combo.families, combo.ideas, stats);
    if (s === null) continue;
    pool += combo.n;
    if (s < score) below += combo.n;
    else if (s === score) equal += combo.n;
  }
  if (pool === 0) return null;
  return Math.round(((below + equal / 2) / pool) * 100);
}

export interface ScatterPoint {
  /** רוחב: קבוצות ליבה, 0–3. */
  readonly x: number;
  /** מקוריות, 0–100. */
  readonly y: number;
  /** כמה משתתפים בנקודה. */
  readonly n: number;
}

/** נקודות לגרף הפיזור. צירופים שנופלים על אותה נקודה מתאחדים. */
export function scatterPoints(stats: CommunityStats): ScatterPoint[] {
  const byKey = new Map<string, ScatterPoint>();
  for (const combo of stats.combos) {
    const y = originalityScore(combo.families, combo.ideas, stats);
    if (y === null) continue;
    const x = Math.max(0, Math.min(3, combo.groupsCount));
    const ry = Math.round(y);
    const key = `${x}:${ry}`;
    const prev = byKey.get(key);
    byKey.set(key, { x, y: ry, n: (prev?.n ?? 0) + combo.n });
  }
  return [...byKey.values()].sort((a, b) => a.x - b.x || a.y - b.y);
}

export interface FamilyShare {
  readonly id: FamilyId;
  readonly name: string;
  readonly group: GroupId;
  readonly share: number;
  readonly mine: boolean;
}

/** כל המשפחות לפי סדר families.ts: איזה חלק מהמשתתפים מצא כל אחת, והאם גם המשתמש. */
export function familyShares(stats: CommunityStats, mine: readonly string[]): FamilyShare[] {
  return FAMILIES.map((f) => ({
    id: f.id,
    name: f.name,
    group: f.group,
    share: shareOf(stats.families[f.id], stats.total),
    mine: mine.includes(f.id),
  }));
}

export interface DistributionRow {
  readonly key: string;
  readonly label: string;
  readonly share: number;
  readonly mine: boolean;
}

/** התפלגות לפי סדר קבוע של מפתחות. */
export function distribution(
  counts: Readonly<Record<string, number>>,
  keys: readonly { readonly key: string; readonly label: string }[],
  total: number,
  mine: readonly string[],
): DistributionRow[] {
  return keys.map(({ key, label }) => ({
    key,
    label,
    share: shareOf(counts[key], total),
    mine: mine.includes(key),
  }));
}

/** הרעיונות לפי סדר ideas.ts. */
export const IDEA_KEYS: readonly { readonly key: IdeaId; readonly label: string }[] = IDEAS.map((i) => ({
  key: i.id,
  label: i.name,
}));
