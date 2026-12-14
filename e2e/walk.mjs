// מריץ תרחיש "פרסונה" בדפדפן אמיתי מול האתר, בלי לכתוב קוד Playwright.
// שימוש: node walk.mjs scenarios/<file>.json   (בתוך שירות ה-e2e, ראו README.md)
// הפלט: out/<name>-<timestamp>/ (צילומים, log.json, profile.txt, result.json) ושורה ב-out/results.jsonl.
import { chromium, devices } from 'playwright';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { lookup } from 'node:dns/promises';

const APP_URL = process.env.APP_URL ?? 'http://app:5173';
const LAST_RESULT_KEY = 'four-ways:last-result';
/** מרווח בין הקשות. המנוע מסמן "קצב לא אנושי" ב-40 תווים בפחות מ-1500ms (integrity.ts). */
const TYPE_DELAY_MS = 90;
const STEP_TIMEOUT_MS = 20_000;

// הטקסטים מהממשק (src/challenge/texts.ts, src/profile/texts.ts).
const T = {
  start: 'מתחילים',
  reroll: 'כינוי אחר',
  resumeDiscard: 'להתחיל מחדש',
  way: (n) => `דרך ${n}`,
  editor: (n) => `עורך הקוד של דרך ${n}`,
  check: 'בדיקה',
  checking: 'בודקים...',
  hint: /^רמז/,
  aiChoice: {
    ai: 'כן, השתמשתי ב-AI. זה חלק מהדרך שלי לחשוב',
    self: 'לא, כתבתי בעצמי',
    withdraw: 'אני רוצה להחליף פתרון',
  },
  explainOpen: 'אסביר במילים',
  explainLabel: (n) => `ההסבר שלך במילים לדרך ${n}`,
  explainSubmit: 'זה הרעיון שלי',
  didYouMeanYes: 'כן, לזה',
  didYouMeanOther: 'לא, התכוונתי למשהו אחר',
  finish: /^סיימתי/,
  prizeClosed: /^כרטיס סגור:/,
};

// ---------- עזרים ----------

/**
 * "app" נקרא בכרום כסיומת ‎.app, שנמצאת ברשימת ה-HSTS: הוא מכריח https והדף לא נטען.
 * לכן הדפדפן פונה לכתובת ה-IP של השירות. Vite מקבל כתובות IP בלי allowedHosts.
 */
async function browserUrl(appUrl) {
  const url = new URL(appUrl);
  if (/^[\d.]+$/.test(url.hostname) || url.hostname === 'localhost') return appUrl;
  url.hostname = (await lookup(url.hostname, { family: 4 })).address;
  return url.toString();
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clean = (s) => (s ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function slotOf(page, n) {
  // ה-li של המשבצת מקבל את שמו מהכותרת "דרך N" (aria-labelledby).
  return page.locator('ol.slots').getByRole('listitem', { name: T.way(n), exact: true });
}

async function textOf(locator) {
  try {
    if ((await locator.count()) === 0) return null;
    return clean(await locator.first().innerText({ timeout: 2000 }));
  } catch {
    return null;
  }
}

async function announcementSeq(page) {
  return page.locator('[role="status"][data-seq]').getAttribute('data-seq', { timeout: 2000 }).catch(() => null);
}

/** אחרי לחיצה שמפעילה את המנוע: מחכים להכרזה חדשה, לשאלת ההדבקה, או למסך הפרופיל. */
async function waitForOutcome(page, seqBefore, slot) {
  const deadline = Date.now() + STEP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const seq = await announcementSeq(page);
    if (seq !== null && seq !== seqBefore) return 'announced';
    if (slot && (await slotOf(page, slot).locator('.ai-question').count()) > 0) return 'question';
    if ((await page.locator('#profile-title').count()) > 0) return 'profile';
    await sleep(100);
  }
  throw new Error(`no feedback within ${STEP_TIMEOUT_MS}ms`);
}

/** התמונה הגלויה אחרי צעד: המשבצת, ההכרזה לקורא המסך, שאלה או דיאלוג פתוחים. */
async function snapshot(page, slot) {
  const view = {
    screen: (await page.locator('#profile-title').count()) > 0
      ? 'profile'
      : (await page.locator('ol.slots').count()) > 0 ? 'challenge' : 'welcome',
    status: await textOf(page.locator('[role="status"][data-seq]')),
  };
  if (slot) {
    const li = slotOf(page, slot);
    view.slotState = await li.getAttribute('class', { timeout: 2000 }).catch(() => null);
    view.feedback = await textOf(li.locator('.feedback'));
    view.tag = await textOf(li.locator('.slot-head .tag'));
    view.question = await textOf(li.locator('.ai-question'));
    view.hints = await textOf(li.locator('ol.hints'));
    view.words = await textOf(li.locator('.words-confirm, .words-saved, form.words'));
    view.nudge = await textOf(li.locator('.nudge'));
    view.slotText = await textOf(li);
  }
  if (view.screen === 'challenge') view.finishCount = await textOf(page.locator('.finish-count'));
  if (view.screen === 'profile') view.headline = await textOf(page.locator('#profile-headline'));
  for (const k of Object.keys(view)) if (view[k] === null) delete view[k];
  return view;
}

// ---------- הצעדים ----------

const STEPS = {
  async start(page, step) {
    const discard = page.getByRole('button', { name: T.resumeDiscard });
    if (await discard.count()) await discard.click();
    // keepNickname (ברירת מחדל: true) — משאירים את הכינוי המוגרל. אחרת מגרילים מחדש (rerolls פעמים, לפחות 1).
    const rerolls = step.keepNickname === false ? Math.max(1, step.rerolls ?? 1) : 0;
    for (let i = 0; i < rerolls; i++) await page.getByRole('button', { name: T.reroll }).click();
    const nickname = await textOf(page.getByTestId('nickname'));
    await page.getByRole('button', { name: T.start }).click();
    await slotOf(page, 1).getByLabel(T.editor(1)).waitFor({ timeout: STEP_TIMEOUT_MS });
    return { nickname };
  },

  async type(page, step) {
    const editor = slotOf(page, step.slot).getByLabel(T.editor(step.slot));
    await editor.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type(step.code, { delay: step.delay ?? TYPE_DELAY_MS });
    return { typed: step.code.length };
  },

  async paste(page, step) {
    const editor = slotOf(page, step.slot).getByLabel(T.editor(step.slot));
    await editor.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    // אירוע paste אמיתי עם clipboardData — כמו Ctrl+V. CodeMirror מכניס את הכול בשינוי אחד.
    await editor.evaluate((el, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, step.code);
    let via = 'paste-event';
    if (!(await editor.innerText()).includes(step.code.slice(0, 10))) {
      await page.keyboard.insertText(step.code);
      via = 'insertText';
    }
    return { pasted: step.code.length, via };
  },

  async check(page, step) {
    const seq = await announcementSeq(page);
    await slotOf(page, step.slot).getByRole('button', { name: T.check, exact: true }).first().click();
    return { outcome: await waitForOutcome(page, seq, step.slot) };
  },

  async answerPaste(page, step, ctx) {
    const slot = step.slot ?? ctx.lastSlot;
    const label = T.aiChoice[step.choice];
    if (!label) throw new Error(`unknown choice "${step.choice}" (ai | self | withdraw)`);
    const seq = await announcementSeq(page);
    await slotOf(page, slot).locator('.ai-question').getByRole('button', { name: label }).click();
    return { outcome: await waitForOutcome(page, seq, null) };
  },

  async hint(page, step) {
    await slotOf(page, step.slot).getByRole('button', { name: T.hint }).click();
    await sleep(300);
    return {};
  },

  async explain(page, step) {
    const li = slotOf(page, step.slot);
    await li.getByRole('button', { name: T.explainOpen }).click();
    await li.getByLabel(T.explainLabel(step.slot)).fill(step.text);
    const seq = await announcementSeq(page);
    await li.getByRole('button', { name: T.explainSubmit }).click();
    // "לזה התכוונת?", "ההסבר נשמר" או בקשה לעוד מילים.
    await li.locator('.words-confirm, .words-saved, [aria-invalid="true"]').first()
      .waitFor({ timeout: STEP_TIMEOUT_MS }).catch(() => {});
    return { announced: (await announcementSeq(page)) !== seq };
  },

  async confirmWords(page, step, ctx) {
    const li = slotOf(page, step.slot ?? ctx.lastSlot);
    const box = li.locator('.words-confirm');
    if (!step.yes) {
      await box.getByRole('button', { name: T.didYouMeanOther }).click();
      return {};
    }
    const seq = await announcementSeq(page);
    await box.getByRole('button', { name: T.didYouMeanYes }).nth(step.option ?? 0).click();
    return { outcome: await waitForOutcome(page, seq, step.slot ?? ctx.lastSlot) };
  },

  async fillSkeleton(page, step, ctx) {
    const form = slotOf(page, step.slot ?? ctx.lastSlot).locator('form.words-option').nth(step.option ?? 0);
    const holes = form.getByRole('spinbutton');
    const n = await holes.count();
    if (n === 0) throw new Error('no skeleton holes visible');
    for (let i = 0; i < Math.min(n, step.values.length); i++) await holes.nth(i).fill(String(step.values[i]));
    const seq = await announcementSeq(page);
    await form.getByRole('button', { name: T.check, exact: true }).click();
    return { holes: n, outcome: await waitForOutcome(page, seq, step.slot ?? ctx.lastSlot) };
  },

  async wait(page, step) {
    await sleep(step.ms ?? 1000);
    return {};
  },

  async hideTab(page, step) {
    const setHidden = (hidden) => page.evaluate((h) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await setHidden(true);
    await sleep(step.ms ?? 5000);
    await setHidden(false);
    return { hiddenMs: step.ms ?? 5000 };
  },

  async finish(page) {
    await page.getByRole('button', { name: T.finish }).click();
    await page.locator('#profile-title').waitFor({ timeout: STEP_TIMEOUT_MS });
    return {};
  },

  async openPrize(page, step) {
    // index מתחיל ב-1, בין הכרטיסים שעדיין סגורים.
    const card = page.getByRole('button', { name: T.prizeClosed }).nth((step.index ?? 1) - 1);
    const aria = await card.getAttribute('aria-label');
    await card.click();
    await sleep(400);
    return { card: aria, opened: await textOf(page.locator('li.prize.is-open .prize-title').last()) };
  },

  async screenshot() {
    return {};
  },
};

// ---------- הרצה ----------

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node walk.mjs scenarios/<file>.json');
    process.exit(2);
  }
  const scenario = JSON.parse(readFileSync(resolve(file), 'utf8'));
  const name = scenario.name ?? 'persona';
  const outDir = join('out', `${name}-${stamp()}`);
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--lang=he-IL'],
  });
  const contextOptions = scenario.viewport === 'mobile'
    ? { ...devices['Pixel 7'] }
    : { viewport: scenario.viewport ?? { width: 1280, height: 900 } };
  const context = await browser.newContext({ ...contextOptions, locale: 'he-IL' });
  const page = await context.newPage();

  const console_ = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console_.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => console_.push(`pageerror: ${e.message}`));

  const log = { name, appUrl: APP_URL, scenario: file, startedAt: new Date().toISOString(), viewport: scenario.viewport ?? null, steps: [] };
  const ctx = { lastSlot: 1 };
  const t0 = Date.now();

  try {
    log.browserUrl = await browserUrl(APP_URL);
    await page.goto(log.browserUrl, { waitUntil: 'networkidle' });
  } catch (error) {
    log.error = `cannot open ${APP_URL} (is "docker compose up -d" running?): ${String(error?.message ?? error).split('\n')[0]}`;
    writeFileSync(join(outDir, 'log.json'), JSON.stringify(log, null, 2));
    await browser.close();
    console.error(log.error);
    process.exit(1);
  }

  const steps = scenario.steps ?? [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const type = step.type;
    const n = String(i + 1).padStart(2, '0');
    const shot = `step-${n}-${type}${step.label ? `-${String(step.label).replace(/[^\w-]+/g, '_')}` : ''}.png`;
    const started = Date.now();
    const entry = { n: i + 1, type, args: step, startedMs: started - t0 };
    try {
      const run = STEPS[type];
      if (!run) throw new Error(`unknown step type "${type}"`);
      entry.info = await run(page, step, ctx);
      entry.ok = true;
    } catch (error) {
      entry.ok = false;
      entry.error = String(error?.message ?? error).split('\n')[0];
      console.error(`step ${n} ${type}: ${entry.error}`);
    }
    if (step.slot) ctx.lastSlot = step.slot;
    entry.durationMs = Date.now() - started;
    entry.visible = await snapshot(page, step.slot ?? (type === 'answerPaste' || type === 'confirmWords' || type === 'fillSkeleton' ? ctx.lastSlot : null));
    await page.screenshot({ path: join(outDir, shot), fullPage: true }).catch((e) => { entry.screenshotError = e.message; });
    entry.screenshot = shot;
    log.steps.push(entry);
    console.log(`${entry.ok ? 'ok  ' : 'FAIL'} ${n} ${type}${step.slot ? ` #${step.slot}` : ''}${entry.visible.feedback ? ` | ${entry.visible.feedback.split('\n')[0]}` : ''}`);
    // "start" שנכשל — אין טעם להמשיך.
    if (!entry.ok && type === 'start') break;
  }

  const raw = await page.evaluate((k) => localStorage.getItem(k), LAST_RESULT_KEY).catch(() => null);
  // האחסון עוטף את התוצאה: { version, result, ... } (progress.ts). שומרים את ה-ChallengeResult עצמו.
  const stored = raw ? JSON.parse(raw) : null;
  const result = stored && 'version' in stored && 'result' in stored ? stored.result : stored;
  const onProfile = (await page.locator('#profile-title').count()) > 0;
  const profileText = onProfile ? clean(await page.locator('main').innerText()) : '';

  log.finishedAt = new Date().toISOString();
  log.totalMs = Date.now() - t0;
  log.console = console_;
  log.profileHeadline = onProfile ? await textOf(page.locator('#profile-headline')) : null;
  log.failedSteps = log.steps.filter((s) => !s.ok).map((s) => s.n);

  writeFileSync(join(outDir, 'log.json'), JSON.stringify(log, null, 2));
  writeFileSync(join(outDir, 'profile.txt'), profileText);
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2));
  if (result) {
    appendFileSync(join('out', 'results.jsonl'), `${JSON.stringify({ synthetic: true, persona: name, at: log.finishedAt, result })}\n`);
  }

  await browser.close();
  console.log(`\n${outDir}  (${log.steps.length} steps, ${log.failedSteps.length} failed, result: ${result ? 'saved' : 'none'})`);
  if (log.profileHeadline) console.log(`headline: ${log.profileHeadline}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
