// טקסטי הממשק של האתגר (הטון: חם ומשועשע, החלטות 3, 4).
// הודעות המנוע עצמן נמצאות ב-src/engine/texts.ts ומגיעות בתוך ה-Verdict.

export const UI_TEXTS = {
  ai: 'אתה רוצה לבדוק את סגנון החשיבה שלך, או של ה-AI שלך? 🤖',
  aiDetail: 'הקוד נכנס מהר מדי בשביל הקלדה של בן אדם, אז מחקנו אותו. כתבו אותו בעצמכם, זה החלק הכיף.',

  titles: {
    new: 'כיוון חדש!',
    wow: 'וואו, לא חשבנו על זה! ✨',
    similar: 'דומה מדי.',
    broken: 'לא עובד.',
    syntax: 'הקוד לא רץ.',
    unsafe: 'מחוץ לגבולות.',
    banned: 'מפר את הכללים.',
    disguised: 'תנאי מוסווה.',
  },
  newGroup: (group: string) => `קבוצה חדשה: ${group}.`,
  sameGroup: (group: string, family: string) => `משפחה חדשה (${family}) בתוך הקבוצה ${group}.`,
  stringNote: 'החזרתם מחרוזת ולא מספר. מתקבל, אבל שימו לב 😉',
  equivalent: (way: number) =>
    `בונוס שקילות 🎁 הפתרון נראה אחרת לגמרי, אבל מתנהג כמו דרך ${way} על רוב המספרים האחרים.`,

  way: (n: number) => `דרך ${n}`,
  lockedAfter: (n: number) => `נפתחת אחרי דרך ${n}`,
  check: 'בדיקה',
  checking: 'בודקים...',
  hint: 'רמז',
  hintsLeft: (left: number) => (left === 0 ? 'אין עוד רמזים' : `עוד ${left}`),
  works: '✓ עובד',
  editorLabel: (n: number) => `עורך הקוד של דרך ${n}`,
  finish: 'סיימתי',
  finishAll: 'סיימתי — לפרופיל',
  elapsed: 'זמן שעבר',
} as const;
