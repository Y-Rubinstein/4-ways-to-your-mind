# ארבע דרכים 🧠

מערכת שמאבחנת את סגנון החשיבה של המשתמש דרך אתגר תכנות אחד:

> **מצאו 4 דרכים שונות לכתוב פונקציה שמקבלת 5 או 7 ומחזירה את השני — בלי if, בלי switch ובלי השוואות.**

על כל פתרון המערכת בודקת שהוא עובד ועומד בכללים, מסווגת אותו למשפחת חשיבה ולרמת חשיבה, ומגיבה מיד ("כיוון חדש!", "דומה מדי לפתרון 1", "וואו, לא חשבנו על זה!").
בסוף מוצג פרופיל חשיבה אישי והשוואה אנונימית למשתמשים אחרים.

## מסמכים

- [PLAN.md](PLAN.md) — תוכנית העבודה ומצב ההתקדמות
- [DECISIONS.md](DECISIONS.md) — יומן ההחלטות

## טכנולוגיות

TypeScript · React + Vite · CodeMirror 6 · acorn · Web Worker · Recharts · Supabase · Vitest · Netlify

## הרצה

הכול רץ ב-Docker, ואין צורך להתקין Node במחשב. Docker Desktop צריך לפעול.

```
docker compose run --rm app npm ci   # התקנת ספריות (פעם ראשונה, ואחרי כל שינוי ב-package.json)
docker compose up -d                 # שרת פיתוח: http://localhost:5173
docker compose run --rm app npm test # הרצת הבדיקות
docker compose down                  # עצירה
```

הוספת ספרייה: `docker compose run --rm app npm install <name>`
