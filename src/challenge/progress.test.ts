import { createChallenge, finishChallenge } from './state';
import {
  LAST_RESULT_KEY, PROGRESS_KEY, PROGRESS_VERSION, clearProgress, loadLastResult, loadProgress, memoryStore,
  saveLastResult, saveProgress,
} from './progress';

const drafts = ['x => 12 -', '', '', ''];

describe('החלטה 78: שמירת התקדמות מקומית', () => {
  test('שמירה וטעינה מחזירות את אותו מצב, טיוטות וזמנים', () => {
    const store = memoryStore();
    const state = createChallenge('ינשוף־כתום־42', 0, 1_000);
    saveProgress(store, { savedAt: 5_000, activeMs: 4_000, state, drafts });
    expect(loadProgress(store)).toEqual({ version: PROGRESS_VERSION, savedAt: 5_000, activeMs: 4_000, state, drafts });
  });

  test('אין שמירה — null', () => {
    expect(loadProgress(memoryStore())).toBeNull();
  });

  test('שמירה מגרסה ישנה נמחקת בשקט', () => {
    const state = createChallenge('n', 0);
    const store = memoryStore({
      [PROGRESS_KEY]: JSON.stringify({ version: PROGRESS_VERSION - 1, savedAt: 0, activeMs: 0, state, drafts }),
    });
    expect(loadProgress(store)).toBeNull();
    expect(store.data.has(PROGRESS_KEY)).toBe(false);
  });

  test('שמירה פגומה נמחקת בשקט: JSON שבור, או מצב בלי שדות', () => {
    const broken = memoryStore({ [PROGRESS_KEY]: '{not json' });
    expect(loadProgress(broken)).toBeNull();
    expect(broken.data.has(PROGRESS_KEY)).toBe(false);

    const partial = memoryStore({
      [PROGRESS_KEY]: JSON.stringify({ version: PROGRESS_VERSION, savedAt: 0, activeMs: 0, state: { nickname: 'n' }, drafts }),
    });
    expect(loadProgress(partial)).toBeNull();
    expect(partial.data.has(PROGRESS_KEY)).toBe(false);
  });

  test('clearProgress מוחק', () => {
    const store = memoryStore();
    saveProgress(store, { savedAt: 0, activeMs: 0, state: createChallenge('n', 0), drafts });
    clearProgress(store);
    expect(loadProgress(store)).toBeNull();
  });

  test('הפרופיל האחרון נשמר ונטען; גרסה ישנה נמחקת', () => {
    const store = memoryStore();
    const result = finishChallenge(createChallenge('n', 0), 60_000);
    saveLastResult(store, result);
    expect(loadLastResult(store)).toEqual(result);

    const old = memoryStore({ [LAST_RESULT_KEY]: JSON.stringify({ version: 0, result }) });
    expect(loadLastResult(old)).toBeNull();
    expect(old.data.has(LAST_RESULT_KEY)).toBe(false);
  });
});
