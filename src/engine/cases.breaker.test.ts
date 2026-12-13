import { analyze, type Accepted, type Verdict } from './analyze';
import { BREAKER_CASES, BREAKER_QUESTIONS, BREAKER_SEQUENCES, type BreakerSequenceCase } from './cases.breaker';
import type { SolutionCase } from './cases';
import { syncExecutor } from './execute';

// BREAKER_WORKER_ONLY לא מורץ כאן בכוונה: הם תוקעים או מזהמים את תהליך הבדיקות (אין Worker ב-jsdom).

function summarize(verdict: Verdict, c: SolutionCase) {
  const summary: Record<string, unknown> = { kind: verdict.kind };
  if (verdict.kind === 'accepted' || verdict.kind === 'similar') {
    summary.family = verdict.family;
    summary.level = verdict.level;
  }
  if (verdict.kind === 'accepted') summary.stringNote = verdict.stringNote;
  if (verdict.kind === 'banned' || verdict.kind === 'disguised') summary.what = verdict.what;

  const expected: Record<string, unknown> = { kind: c.expect.kind };
  if (c.expect.family) expected.family = c.expect.family;
  if (c.expect.level) expected.level = c.expect.level;
  if (c.expect.kind === 'accepted') expected.stringNote = c.expect.stringNote ?? false;
  if (c.expect.what) expected.what = c.expect.what;
  return { actual: { ...summary, why: c.why }, expected: { ...expected, why: c.why } };
}

async function acceptAll(codes: readonly string[]): Promise<Accepted[]> {
  const accepted: Accepted[] = [];
  for (const code of codes) {
    const v = await analyze(code, accepted, syncExecutor);
    if (v.kind !== 'accepted') throw new Error(`previous לא התקבל: ${code} → ${v.kind}`);
    accepted.push({ code, family: v.family, level: v.level, fingerprint: v.fingerprint });
  }
  return accepted;
}

describe('מקרי תקיפה — החלטות 2–11, 24–33, 42–53', () => {
  test.each(BREAKER_CASES.map((c) => [c.code.replace(/\s+/g, ' '), c] as const))('%s', async (_name, c) => {
    const verdict = await analyze(c.code, [], syncExecutor);
    const { actual, expected } = summarize(verdict, c);
    expect(actual).toMatchObject(expected);
    expect(verdict.message.length).toBeGreaterThan(0);
  });
});

describe('מקרי תקיפה עם פתרונות קודמים — החלטות 7, 9, 26, 51, 52', () => {
  test.each(BREAKER_SEQUENCES.map((c) => [`${c.previous.join(' | ')} ⟵ ${c.code.replace(/\s+/g, ' ')}`, c] as const))(
    '%s',
    async (_name, c: BreakerSequenceCase) => {
      const previous = await acceptAll(c.previous);
      const verdict = await analyze(c.code, previous, syncExecutor);
      const { actual, expected } = summarize(verdict, c);
      expect(actual).toMatchObject(expected);
    },
  );

  test('החלטה 52: רוויה — אין שקילות נסתרת עם Math.sign', async () => {
    const previous = await acceptAll(['x => 6 - Math.sign(x - 6)']);
    const v = await analyze('x => [5, 7].filter(n => n - x)[0]', previous, syncExecutor);
    expect(v.kind).toBe('accepted');
    if (v.kind === 'accepted') expect(v.equivalentTo).toBeNull();
  });

  test('כל השאלות הפתוחות הוכרעו', () => {
    expect(BREAKER_QUESTIONS).toHaveLength(0);
  });
});
