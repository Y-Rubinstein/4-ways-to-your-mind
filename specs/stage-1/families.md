# families.ts — אפיון

**שלב:** 1 · **סטטוס:** טיוטה · **החלטות:** 9, 10, 11, 12, 13, 23

## מה ולמה
מילון המונחים של המערכת: הקבוצות, המשפחות ורמות החשיבה, עם השמות שהמשתמש רואה.
כל שאר המנוע (המסווג, זיהוי הדמיון, הפרופיל) והממשק מתייחסים לסיווג דרך המזהים שמוגדרים כאן, ולכן הקובץ הזה נבנה ראשון.
הוא קובץ נתונים: אין בו לוגיקת סיווג.

## דרישות
- ד1. **שלוש קבוצות ליבה + פורץ דרך** (החלטה 10): מתמטי 🔢, בוליאני ⚡, מבני נתונים 🗂️, ופורץ דרך ✨.
  פורץ דרך מסומן כקבוצה שאינה ליבה: הוא לא נספר ברוחב (1–3 קבוצות, החלטה 13) ואין לו ארכיטיפ (החלטה 12).
- ד2. מזהי הקבוצות: `math`, `bool`, `struct`, `break` — זהים לערכי `data-group` שבכלל `ui.md` (החלטה 23).
- ד3. אחת-עשרה משפחות, וכל משפחה שייכת לקבוצה אחת בדיוק (החלטה 10). השמות המדויקים (בלי התוספות שבסוגריים בהחלטה 10):
  - מתמטי: סכום קבוע · מכפלה קבועה · מודולו · סכום ספרות · פונקציות מתמטיות
  - בוליאני: XOR / ביטים · הפיכת ספרה בינארית
  - מבני נתונים: מיפוי · מערך לפי אינדקס · השלמה
  - פורץ דרך: פורץ דרך
- ד4. ארבע רמות חשיבה בסדר עולה (החלטה 11; הסדר נחוץ ל"רמת שיא" ול"מסלול הרמות", החלטה 13):
  ישירה 🟢 < עמוקה 🔵 < יצירתית 🟣 < מכלילה 🟡.
- ד5. לכל משפחה נשמרת דוגמה **להצגה** לכל תא לא ריק בטבלה של החלטה 11 — בדיוק לפי הטבלה בסעיף "נתוני הדוגמאות". הדוגמאות הן טקסט להצגה, לא קוד שחייב לרוץ.
  הדוגמאות שבהחלטה 10 (`[0,1,2,3,4,7,6,5][x]` וכו') אינן נשמרות כאן — הן חומר לספריית הבדיקות.
- ד6. משפחת פורץ דרך: הרמה שלה קבועה — יצירתית (החלטה 11, "אוטומטי"), והיא אף פעם אינה "דומה מדי" (החלטה 9). אין לה דוגמאות.
- ד7. הקובץ הוא המקור היחיד למזהים ולשמות האלה. אין בו imports, ואין תלות ב-React או ב-DOM. (החלטה 23, כלל engine)

## נתוני הדוגמאות
| משפחה | ישירה | עמוקה | יצירתית | מכלילה |
|---|---|---|---|---|
| constant-sum | `12 - x` | `6 + (6 - x)` | | `5 + 7 - x` |
| constant-product | | `35 / x` | `35 * x ** -1` | `5 * 7 / x` |
| modulo | | `(x + 2) % 4 + 4` | | |
| digit-sum | | | `ספרות של 30 - x` | |
| math-functions | | | `Math.abs, cos...` | |
| xor-bits | | `x ^ 2` | `(~x & 7) \| 5` | `x ^ 5 ^ 7` |
| binary-digit-flip | | | `101 ↔ 111` | |
| mapping | `{5:7, 7:5}[x]` | | | |
| array-index | | `"1234765"[x - 1]` | | |
| complement | | | `"57".replace(x, "")` | `Set + delete` |
| breakthrough | | | | |

כל תא הוא מחרוזת אחת, בדיוק כפי שכתוב (בטבלה, `\|` הוא התו `|`).

## ממשק
```ts
export type GroupId = 'math' | 'bool' | 'struct' | 'break';
export type FamilyId =
  | 'constant-sum' | 'constant-product' | 'modulo' | 'digit-sum' | 'math-functions'
  | 'xor-bits' | 'binary-digit-flip'
  | 'mapping' | 'array-index' | 'complement'
  | 'breakthrough';
export type LevelId = 'direct' | 'deep' | 'creative' | 'generalizing';

export interface Group {
  readonly id: GroupId;
  readonly name: string;
  readonly emoji: string;
  readonly isCore: boolean;          // false רק ב-break
}
export interface Level {
  readonly id: LevelId;
  readonly name: string;
  readonly emoji: string;
  readonly rank: number;             // 0..3
}
export interface Family {
  readonly id: FamilyId;
  readonly group: GroupId;
  readonly name: string;
  readonly examples: Readonly<Partial<Record<LevelId, string>>>;
  readonly isBreakthrough: boolean;  // true רק ב-breakthrough
  readonly fixedLevel?: LevelId;     // 'creative' רק ב-breakthrough
}

export const GROUPS: readonly Group[];    // בסדר של ד1
export const FAMILIES: readonly Family[]; // בסדר של ד3
export const LEVELS: readonly Level[];    // בסדר של ד4

export function getGroup(id: GroupId): Group;
export function getFamily(id: FamilyId): Family;
export function getLevel(id: LevelId): Level;
export function familiesOf(group: GroupId): Family[]; // מחזיר מערך חדש
```

## קריטריוני קבלה
- [ ] ק1. `GROUPS` מכיל 4 קבוצות במזהים `math`, `bool`, `struct`, `break`, בסדר הזה.
- [ ] ק2. `isCore` הוא `true` ב-`math`, `bool`, `struct`, ו-`false` ב-`break`.
- [ ] ק3. `FAMILIES` מכיל בדיוק 11 משפחות, וכל מזהה מופיע פעם אחת.
- [ ] ק4. `familiesOf` מחזיר 5 משפחות ל-`math`, 2 ל-`bool`, 3 ל-`struct`, 1 ל-`break` — לפי השיוך בד3.
- [ ] ק5. `group` של כל משפחה הוא מזהה קיים ב-`GROUPS`.
- [ ] ק6. `LEVELS` מכיל 4 רמות, ו-`rank` הוא 0, 1, 2, 3 בסדר ישירה, עמוקה, יצירתית, מכלילה.
- [ ] ק7. השמות והאימוג'י של כל קבוצה ורמה, והשמות של כל משפחה, תואמים בדיוק לד1, ד3 וד4.
- [ ] ק8. `examples` של כל משפחה תואם בדיוק לטבלה "נתוני הדוגמאות": כל תא מלא קיים עם המחרוזת המדויקת, וכל תא ריק הוא `undefined`.
- [ ] ק9. `isBreakthrough` הוא `true` ו-`fixedLevel` הוא `'creative'` רק במשפחה `breakthrough`. בכל השאר `isBreakthrough` הוא `false` ו-`fixedLevel` הוא `undefined`.
- [ ] ק10. `getGroup`, `getFamily`, `getLevel` מחזירים את הפריט עם המזהה שהתבקש.
- [ ] ק11. הנתונים מוקפאים לעומק: ניסיון לשנות קבוצה, משפחה, רמה או אובייקט `examples` נכשל (`Object.isFrozen` בכל הרמות).
- [ ] ק12. שינוי במערך שהחזיר `familiesOf` לא משפיע על `FAMILIES` או על קריאה הבאה.
- [ ] ק13. הקובץ לא מייבא אף מודול.

## מקרי קצה
- מזהה לא קיים בזמן ריצה (`getGroup`, `getFamily`, `getLevel`, `familiesOf` עם `'x' as ...`) → זורק `Error` עם הודעה שכוללת את המזהה.

## מחוץ לתחום
- זיהוי משפחה ורמה מקוד — `features.ts` + `classifier.ts`, `keywords.ts`.
- כלל "מכלילה" (שימוש ב-5 וב-7 עצמם, החלטה 11) — משימת "זיהוי רמת חשיבה".
- חוקי "דומה מדי" ושקילות נסתרת — `similarity.ts`.
- ההערות בהחלטה 10 (חשבון בוליאני נפסל, שיקוף סביב הממוצע, מחלקות כמיפוי) — כללים למסווג, לא נתונים.
- ארכיטיפים ותגים (החלטה 12) — שלב 3, "ארכיטיפים + תבניות טקסט".
- תיאורי משפחות לגלריה וטקסטי משוב — יתווספו במשימה שצריכה אותם (משוב: שלב 2; גלריה: שלב 3).
- החלפת `GROUPS` ו-`LEVELS` המקומיים ב-`src/App.tsx` בייבוא מ-`families.ts` — שלב 2.
- צבעים לכל קבוצה — `tokens.css`.

## הכרעות שמחכות לאישור (ברירת מחדל מוצעת)
1. **"טקסטים" ב-PLAN** — כאן רק שמות ואימוג'י. תיאורים וטקסטי משוב נבנים במשימה שצריכה אותם.
2. **פורץ דרך** — "3 + 1" כמו בהחלטה 10: קבוצה עם `isCore: false`, לא קבוצה רביעית שווה.
3. **תאים שאינם קוד** — נשמרים כטקסט להצגה בדיוק כמו בטבלה. גרסאות שאפשר להריץ שייכות לספריית הבדיקות.
4. **מזהים באנגלית** — כמו בממשק.
