import { CASES } from './cases';
import { analyze } from './analyze';
import { syncExecutor } from './execute';

describe('ספריית הפתרונות — החלטות 2–11, 24–32', () => {
  test('יש לפחות 60 מקרים', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(60);
  });

  test.each(CASES.map((c) => [c.code.replace(/\s+/g, ' '), c] as const))('%s', async (_name, c) => {
    const verdict = await analyze(c.code, [], syncExecutor);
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

    expect({ ...summary, why: c.why }).toMatchObject({ ...expected, why: c.why });
    expect(verdict.message.length).toBeGreaterThan(0);
  });
});
