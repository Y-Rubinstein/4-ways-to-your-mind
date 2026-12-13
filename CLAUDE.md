# ארבע דרכים — הקשר לעבודה

אתגר תכנות שמאבחן סגנון חשיבה. תיאור מלא: [README.md](README.md).

## מסמכי המקור (Spec-Driven)
- [DECISIONS.md](DECISIONS.md) — **החוקה**. כל קוד חייב להתאים לה. אם משהו סותר החלטה — עוצרים ושואלים.
- [PLAN.md](PLAN.md) — המשימות ומצב ההתקדמות.
- `specs/stage-N/<task>.md` — אפיון מפורט לכל משימה (נוצר עם `/spec`).

סדר הסמכות: DECISIONS ← spec של המשימה ← הקוד. משנים קודם את המסמך, ואז את הקוד.

## מחזור עבודה (החלטה 16)
תדריך ← בנייה ← בדיקה ← הדגמה ← אישור ← commit.
- לא עוברים למשימה הבאה ולא עושים commit בלי אישור מפורש של המשתמש.
- בדיקות נכתבות **לפני** הקוד, מתוך ה-spec.

## פקודות — Docker בלבד (החלטה 17)
Node לא מותקן במחשב. לעולם לא להריץ `npm`/`npx`/`vite`/`vitest` ישירות.
```
docker compose run --rm app npm test          # בדיקות
docker compose run --rm app npm run build     # בדיקת טיפוסים + בנייה
docker compose run --rm app npm install <pkg> # הוספת ספרייה
docker compose up -d                          # שרת פיתוח: http://localhost:5173
```

## מבנה
- `src/engine/` — המנוע (שלב 1): פונקציות טהורות, בלי React.
- `src/components/` — ממשק (שלב 2 ואילך).
- `src/styles/tokens.css` — כל ערכי העיצוב.

## שינוי החלטה
לא עורכים החלטה קיימת. מוסיפים החלטה חדשה בסוף עם `/decision`, ומציינים איזו היא מחליפה.

## כלים בפרויקט
- סקילים: `/spec` (תדריך), `/decision` (רישום החלטה), `/wrap-up` (סגירת משימה).
- סוכנים: `test-writer` (בדיקות מה-spec), `decision-checker` (התאמה לחוקה), `ui-reviewer` (עיצוב, נגישות, RTL).
