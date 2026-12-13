# ארבע דרכים — הקשר לעבודה

אתגר תכנות שמאבחן סגנון חשיבה. תיאור מלא: [README.md](README.md).

## מסמכי המקור (Spec-Driven)
- [DECISIONS.md](DECISIONS.md) — **החוקה**. כל קוד חייב להתאים לה. אם משהו סותר החלטה — עוצרים ושואלים.
- [PLAN.md](PLAN.md) — המשימות ומצב ההתקדמות.
- `specs/stage-N/<task>.md` — אפיון מפורט לכל משימה (נוצר עם `/spec`).

סדר הסמכות: DECISIONS ← spec של המשימה ← הקוד. משנים קודם את המסמך, ואז את הקוד.

## מחזור עבודה (החלטה 16)
תדריך ← בנייה ← בדיקה ← הדגמה ← אישור ← commit. **יחידת האישור וה-commit היא שלב** ב-PLAN.
- בתוך שלב, לכל משימה: `/spec` ← אישור ה-spec ← בדיקות (לפני הקוד) ← מימוש עד שהבדיקות עוברות ← סימון `[x]` ב-PLAN.
- בסוף שלב: `/wrap-up` ← הדגמה ← אישור מפורש ← commit. לא עוברים לשלב הבא ולא עושים commit בלי אישור.

## פקודות — Docker בלבד (החלטה 17)
Node לא מותקן במחשב. לעולם לא להריץ `npm`/`npx`/`vite`/`vitest` ישירות.
```
docker compose run --rm app npm ci            # התקנת ספריות: פעם ראשונה ואחרי כל שינוי ב-package.json
docker compose run --rm app npm test          # בדיקות
docker compose run --rm app npm run build     # בדיקת טיפוסים + בנייה
docker compose run --rm app npm install <pkg> # הוספת ספרייה
docker compose up -d                          # שרת פיתוח: http://localhost:5173
docker compose down                           # עצירה
```

## מבנה
- `src/engine/` — המנוע (שלב 1): פונקציות טהורות, בלי React.
- `src/components/` — ממשק (שלב 2 ואילך).
- `src/styles/tokens.css` — צבעים ופונטים.

## שינוי החלטה
החלטה חדשה נרשמת תמיד **בסוף** DECISIONS.md עם `/decision`, ומציינת איזו החלטה היא מחליפה.
העריכה היחידה המותרת בהחלטה קיימת: הוספת שורה `*הוחלפה ב:* החלטה X`.

## כלים בפרויקט
- סקילים: `/spec` (תדריך למשימה), `/decision` (רישום החלטה), `/wrap-up` (סגירת שלב).
- סוכנים:
  - `spec-reviewer` — בודק spec לפני אישור.
  - `test-writer` — בדיקות מה-spec, בלי לראות מימוש.
  - `solution-breaker` — מנסה להפיל את המנוע בפתרונות מטעים.
  - `decision-checker` — התאמת שינויים לחוקה.
  - `ui-reviewer` — עיצוב, נגישות, RTL.
