// טקסטי הממשק של האתגר. הטון: חם, ענייני ומשועשע, בלי אימוג'י (החלטות 3, 4, 72, 73).
// הודעות המנוע עצמן נמצאות ב-src/engine/texts.ts ומגיעות בתוך ה-Verdict.

export const UI_TEXTS = {
  // החלטה 50: כשהקוד נכנס בבת אחת שואלים, לא פוסלים. המשתמש בוחר.
  aiQuestion: 'הקוד הגיע בבת אחת. איך הוא נוצר?',
  aiQuestionDetail: 'אין כאן תשובה לא נכונה. אנחנו רק רוצים לקרוא נכון את הדרך שלך.',
  aiChoiceAi: 'כן, השתמשתי ב-AI. זה חלק מהדרך שלי לחשוב',
  aiChoiceSelf: 'לא, כתבתי בעצמי',
  aiChoiceWithdraw: 'אני רוצה להחליף פתרון',
  withdrawnTitle: 'דף חלק.',
  withdrawn: 'הטיוטה נוקתה, בלי שום חשבון. אפשר לכתוב מחדש.',
  aiDeclaredTag: 'עבודה עם AI',
  aiDeclaredNote: 'נרשם כעבודה משותפת עם AI: נספר ברוחב, לא ברמה.',

  // החלטה 51: ההצעה למי שנתקע
  nudge: 'נתקעת? אפשר להסביר במילים, לבקש רמז או לעבור לפרופיל. גם עצירה כאן מספרת לנו משהו.',
  nudgeClose: 'סגירת ההצעה',

  // החלטה 78: אתגר פתוח מהפעם הקודמת, במסך הפתיחה
  resumeOpen: 'יש לך אתגר פתוח מהפעם הקודמת',
  resumeContinue: 'להמשיך',
  resumeDiscard: 'להתחיל מחדש',

  titles: {
    new: 'כיוון חדש!',
    wow: 'וואו, לא חשבנו על זה!',
    similar: 'דומה מדי.',
    broken: 'לא עובד.',
    syntax: 'הקוד לא רץ.',
    unsafe: 'מחוץ לגבולות.',
    banned: 'מפר את הכללים.',
    disguised: 'תנאי מוסווה.',
  },
  newGroup: (group: string) => `קבוצה חדשה: ${group}.`,
  sameGroup: (group: string, family: string) => `משפחה חדשה (${family}) בתוך הקבוצה ${group}.`,
  stringNote: 'החזרתם מחרוזת ולא מספר. מתקבל, רק שתדעו.',
  equivalent: (way: number) =>
    `בונוס שקילות: הפתרון נראה אחרת לגמרי, אבל על רוב המספרים האחרים הוא מתנהג כמו דרך ${way}.`,

  sameIdea: 'אותו רעיון, כלי אחר. מעניין.',

  // החלטה 71: הכפתור זמין בכל משבצת פעילה, מהרגע הראשון.
  explainOpen: 'אסביר במילים',
  explainLabel: (n: number) => `ההסבר שלך במילים לדרך ${n}`,
  // Must not hint at any solution: describe how to write an idea, not an idea.
  explainPlaceholder: 'מה עושים עם המספר שמתקבל? כתבו את הרעיון, ואם יש מספרים שמשתתפים בו, כתבו גם אותם.',
  explainSubmit: 'זה הרעיון שלי',
  explainCancel: 'ביטול',
  explainSaved: 'ההסבר נשמר ויופיע בפרופיל, תחת "רעיונות שלא הגיעו לקוד". אפשר להמשיך בקוד, או ללחוץ "סיימתי".',
  explainShort: 'כתבו לפחות שלוש מילים, כדי שנבין את הרעיון.',
  didYouMean: 'לזה התכוונת?',
  didYouMeanYes: 'כן, לזה',
  didYouMeanOther: 'לא, התכוונתי למשהו אחר',
  skeletonIntro: 'הכיוון ברור. חסרים רק המספרים, השלימו אותם בשלד:',
  skeletonParam: (name: string) => `הערך של ${name}`,
  skeletonCheck: 'בדיקה',
  noTemplate: 'את הכיוון הזה קשה לנו לתרגם מתיאור. נסו לכתוב אותו בקוד, או לתאר בפירוט רב יותר. ההסבר נשמר ויופיע בפרופיל.',
  wrongParams: 'הכיוון ברור, אבל משהו בפרטים לא מסתדר. בדקו את המספרים.',
  byWords: 'פתרון במילים',

  way: (n: number) => `דרך ${n}`,
  lockedAfter: (n: number) => `נפתחת אחרי דרך ${n}`,
  check: 'בדיקה',
  checking: 'בודקים...',
  hint: 'רמז',
  hintsLeft: (left: number) => (left === 0 ? 'אין עוד רמזים' : `עוד ${left}`),
  works: '✓ עובד',
  editorLabel: (n: number) => `עורך הקוד של דרך ${n}`,
  finish: 'סיימתי',
  finishAll: 'סיימתי, לפרופיל',
  elapsed: 'זמן שעבר',
} as const;
