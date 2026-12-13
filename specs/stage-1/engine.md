# המנוע — אפיון (שלב 1)

**שלב:** 1 · **סטטוס:** מאושר · **החלטות:** 2–11, 24–27

## מה ולמה
המנוע מקבל קוד של פתרון ואת הפתרונות שכבר התקבלו, ומחזיר פסק דין אחד: עובד או לא, האם הוא מפר כללים, ולאיזו משפחה ורמה הוא שייך.
הוא פונקציה טהורה, חוץ מההרצה עצמה, שמוזרקת מבחוץ: ב-Worker בדפדפן, ובאופן סינכרוני בבדיקות.

## צורת הפתרון (החלטה 24)
המשתמש יכול לכתוב כל אחת מהצורות האלה, וכולן שקולות:
- `const swap = (x) => 12 - x;` (וכל הצהרת `const`/`let`/`var` של פונקציה)
- `function swap(x) { return 12 - x; }`
- `x => 12 - x` או `(x) => { return 12 - x; }`
- ביטוי בלבד: `12 - x` (המשתנה הוא `x`)

## ממשק
```ts
// src/engine/analyze.ts
export type Verdict =
  | { kind: 'syntax'; message: string }                 // שגיאת תחביר → "לא עובד"
  | { kind: 'unsafe'; message: string }                 // גישה אסורה (רשת, eval...) → "מפר כללים"
  | { kind: 'banned'; message: string; what: string }   // if / switch / אופרטור השוואה → "מפר כללים"
  | { kind: 'disguised'; message: string; what: string }// טרנרי, && / || / ??, לולאה עם תנאי → "תנאי מוסווה" 🦁
  | { kind: 'broken'; message: string; got5: unknown; got7: unknown } // לא מחזיר 7 ו-5
  | { kind: 'similar'; family: FamilyId; level: LevelId; similarTo: number; message: string } // אותה משפחה כמו פתרון קודם
  | { kind: 'accepted'; family: FamilyId; level: LevelId;
      isNewGroup: boolean;            // קבוצה שעוד לא הופיעה
      stringNote: boolean;            // החזיר "7" במקום 7 (החלטה 5)
      equivalentTo: number | null;    // אינדקס פתרון קודם עם שקילות נסתרת (החלטה 7)
      fingerprint: Fingerprint; message: string };

export interface Accepted { code: string; family: FamilyId; level: LevelId; fingerprint: Fingerprint }

export type Executor = (code: string, inputs: number[]) => Promise<RunResult>;
export function analyze(code: string, previous: Accepted[], exec: Executor): Promise<Verdict>;

// src/engine/execute.ts — הרצה סינכרונית (משמשת את ה-Worker ואת הבדיקות)
export function executeSync(code: string, inputs: number[]): RunResult;
export const syncExecutor: Executor;
```

## סדר הבדיקה
תחביר ← בטיחות ← if/switch/השוואה ← תנאי מוסווה ← הרצה (5 ו-7) ← סיווג ← דמיון.
הבדיקות הסטטיות רצות על כל הקוד, כולל פונקציות עזר.

## קריטריוני קבלה מרכזיים
- כל הפתרונות בטבלאות של החלטות 10 ו-11 מתקבלים ומסווגים למשפחה ולרמה שבטבלה.
- `"7"` במקום `7`: מתקבל עם `stringNote: true`.
- פתרון ממשפחה שכבר התקבלה: `similar`, חוץ מפורץ דרך, שאף פעם אינו `similar`.
- שני פתרונות ממשפחות שונות שמתנהגים אותו דבר על רוב הקלטים 0–20: `equivalentTo` (החלטה 26).
