// הלקוח של Supabase (החלטות 64–67): שקט בלי מפתחות, מבנה השורה, העמודות המסוכמות וניסיון חוזר.
import type { Mock } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import {
  fetchCommunityStats, isCommunityConfigured, resetCommunityForTests, saveResult, sendReport, updatePrizeChoices,
} from './client';
import { summarize } from './summary';
import { makeResult } from './fixtures';
import type { PrizeChoice } from '../challenge/state';

const CHOICE: PrizeChoice = { familyId: 'mapping', level: 'direct', order: 1, msFromProfileOpen: 5_000 };
const CHOICES: readonly PrizeChoice[] = [CHOICE, { familyId: 'xor-bits', level: 'deep', order: 2, msFromProfileOpen: 9_000 }];

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));

type Reply = { data: unknown; error: unknown };

/** לקוח מדומה: רושם כל קריאה, ומחזיר תשובות מהתור (ברירת מחדל — הצלחה). */
function fakeClient(replies: (Reply | Error)[] = []) {
  const calls: { op: string; table?: string; payload?: unknown; fn?: string; args?: unknown }[] = [];
  const next = (): Promise<Reply> => {
    const r = replies.shift() ?? { data: true, error: null };
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  };
  const client = {
    from: (table: string) => ({
      insert: (payload: unknown) => {
        calls.push({ op: 'insert', table, payload });
        return next();
      },
      select: () => ({
        maybeSingle: () => {
          calls.push({ op: 'select', table });
          return next();
        },
      }),
    }),
    rpc: (fn: string, args: unknown) => {
      calls.push({ op: 'rpc', fn, args });
      return next();
    },
  };
  (createClient as Mock).mockReturnValue(client);
  return calls;
}

const configure = () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
};

beforeEach(() => {
  resetCommunityForTests(0);
  (createClient as Mock).mockReset();
  vi.stubEnv('VITE_SUPABASE_URL', '');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('החלטה 64: בלי מפתחות — שום קריאה, שום שגיאה', () => {
  test('isCommunityConfigured הוא false', () => {
    expect(isCommunityConfigured()).toBe(false);
  });

  test('כל הפונקציות מחזירות בשקט, בלי ליצור לקוח', async () => {
    const error = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    expect(await saveResult(makeResult())).toBeNull();
    expect(await updatePrizeChoices([CHOICE])).toBe(false);
    expect(await fetchCommunityStats()).toBeNull();
    expect(await sendReport({ code: '12 - x', verdict: null, note: 'טעות' })).toBe(false);
    expect(createClient).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  test('מפתח אחד בלבד — עדיין לא מוגדר', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    expect(isCommunityConfigured()).toBe(false);
  });
});

describe('החלטה 64: saveResult — מבנה השורה', () => {
  test('שורה אחת ל-results, עם ה-ChallengeResult המלא והעמודות המסוכמות', async () => {
    configure();
    const calls = fakeClient();
    const result = makeResult();
    const saved = await saveResult(result);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ op: 'insert', table: 'results' });
    const row = calls[0].payload as Record<string, unknown>;
    expect(saved).not.toBeNull();
    expect(row.id).toBe(saved!.id);
    expect(row.edit_token).toBe(saved!.token);
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(row.edit_token).not.toBe(row.id);
    expect(row.nickname).toBe(result.nickname);
    // כל הניסיונות נשמרים, כולל קוד שנפסל.
    expect(row.result).toEqual(JSON.parse(JSON.stringify(result)));
    expect(JSON.stringify(row.result)).toContain('x == 5 ? 7 : 5');
    expect(row).toMatchObject(summarize(result));
    // בלי IP ובלי מייל.
    expect(Object.keys(row).sort()).toEqual([
      'ai_declared_count', 'archetype', 'edit_token', 'families', 'finished_early', 'groups_count', 'has_breakthrough',
      'id', 'ideas', 'ideas_count', 'nickname', 'peak_level', 'result', 'total_ms', 'words_count',
    ]);
  });

  test('יצירת הלקוח בלי שמירת סשן', async () => {
    configure();
    fakeClient();
    await saveResult(makeResult());
    expect(createClient).toHaveBeenCalledWith('https://example.supabase.co', 'anon-key', expect.objectContaining({
      auth: expect.objectContaining({ persistSession: false }),
    }));
  });
});

describe('החלטה 64: summarize — העמודות המסוכמות', () => {
  test('פתרונות ממתמטי, מבני ופורץ דרך', () => {
    const s = summarize(makeResult());
    expect(s).toEqual({
      archetype: 'mathematician',
      groups_count: 2,
      ideas_count: 2,
      peak_level: 'creative',
      families: ['breakthrough', 'constant-sum', 'mapping'],
      ideas: ['breakthrough', 'lookup', 'pair-constant'],
      has_breakthrough: true,
      ai_declared_count: 0,
      words_count: 0,
      finished_early: true,
      total_ms: 125_000,
    });
  });

  test('בלי פתרונות: הסייר, בלי רמת שיא', () => {
    const s = summarize(makeResult({ solutions: [] }));
    expect(s.archetype).toBe('explorer');
    expect(s.peak_level).toBeNull();
    expect(s.families).toEqual([]);
    expect(s.groups_count).toBe(0);
    expect(s.has_breakthrough).toBe(false);
  });
});

describe('החלטה 64: ניסיון חוזר אחד בכשל רשת, ואז ויתור שקט', () => {
  test('כשל רשת ואז הצלחה — נשמר', async () => {
    configure();
    const calls = fakeClient([new Error('Failed to fetch')]);
    expect(await saveResult(makeResult())).not.toBeNull();
    expect(calls).toHaveLength(2);
    // אותו מזהה בשני הניסיונות: בלי כפילות.
    expect((calls[0].payload as { id: string }).id).toBe((calls[1].payload as { id: string }).id);
  });

  test('שני כשלי רשת — מוותרים בשקט', async () => {
    configure();
    const error = vi.spyOn(console, 'error');
    const calls = fakeClient([
      { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } },
      new Error('offline'),
    ]);
    expect(await saveResult(makeResult())).toBeNull();
    expect(calls).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });

  test('שגיאה של השרת (עם קוד) — בלי ניסיון חוזר', async () => {
    configure();
    const calls = fakeClient([{ data: null, error: { message: 'denied', code: '42501' } }]);
    expect(await saveResult(makeResult())).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe('החלטה 64: updatePrizeChoices — עדכון השורה שכבר נשמרה', () => {
  test('קורא ל-set_prize_choices עם המזהה והסוד של השמירה האחרונה', async () => {
    configure();
    const calls = fakeClient();
    const saved = await saveResult(makeResult());
    expect(await updatePrizeChoices(CHOICES)).toBe(true);
    expect(calls[1]).toEqual({
      op: 'rpc',
      fn: 'set_prize_choices',
      args: { p_id: saved!.id, p_token: saved!.token, p_choices: CHOICES },
    });
  });

  test('בלי שמירה קודמת, או בלי ערך — לא קורה כלום', async () => {
    configure();
    const calls = fakeClient();
    expect(await updatePrizeChoices([CHOICE])).toBe(false);
    await saveResult(makeResult());
    expect(await updatePrizeChoices(undefined)).toBe(false);
    expect(calls.filter((c) => c.op === 'rpc')).toHaveLength(0);
  });

  test('השמירה נכשלה — אין מה לעדכן', async () => {
    configure();
    const calls = fakeClient([{ data: null, error: { message: 'x', code: '23514' } }]);
    await saveResult(makeResult());
    expect(await updatePrizeChoices([CHOICE])).toBe(false);
    expect(calls.filter((c) => c.op === 'rpc')).toHaveLength(0);
  });
});

describe('החלטות 66, 67: fetchCommunityStats ו-sendReport', () => {
  test('קורא את community_stats ומפענח', async () => {
    configure();
    const calls = fakeClient([{ data: { total: 3, families: { mapping: 2 }, combos: [] }, error: null }]);
    const stats = await fetchCommunityStats();
    expect(calls[0]).toEqual({ op: 'select', table: 'community_stats' });
    expect(stats?.total).toBe(3);
    expect(stats?.families).toEqual({ mapping: 2 });
  });

  test('הדיווח מצביע על השורה של אותו אתגר, שנשמרת בסוף', async () => {
    configure();
    const calls = fakeClient();
    const verdict = { kind: 'withdrawn', message: 'x' } as const;
    expect(await sendReport({ code: '12 - x', verdict, note: '  זה חדש  ' })).toBe(true);
    const saved = await saveResult(makeResult());
    const report = calls[0].payload as Record<string, unknown>;
    expect(calls[0]).toMatchObject({ op: 'insert', table: 'reports' });
    expect(report).toEqual({ result_id: saved!.id, code: '12 - x', verdict, note: 'זה חדש' });
  });
});

describe('החלטה 80: engineErrors נשלח בתוך result, בלי עמודה חדשה', () => {
  const ERR = { slot: 1, code: 'x => 35 / x', message: 'boom' };

  test('השדה נמצא ב-jsonb של result, והעמודות המסוכמות לא משתנות', async () => {
    configure();
    const calls = fakeClient();
    const result = makeResult({ engineErrors: [ERR] });
    await saveResult(result);
    const row = calls[0].payload as Record<string, unknown>;
    expect((row.result as { engineErrors: unknown }).engineErrors).toEqual([ERR]);
    expect(Object.keys(row)).not.toContain('engine_errors');
    expect(summarize(result)).toEqual(summarize(makeResult()));
  });
});
