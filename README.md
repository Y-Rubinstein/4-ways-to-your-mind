# ארבע דרכים 🧠

מערכת שמאבחנת את סגנון החשיבה של המשתמש דרך אתגר תכנות אחד:

> **מצאו 4 דרכים שונות לכתוב פונקציה שמקבלת 5 או 7 ומחזירה את השני — בלי if, בלי switch ובלי השוואות.**

על כל פתרון המערכת בודקת שהוא עובד ועומד בכללים, מסווגת אותו למשפחת חשיבה ולרמת חשיבה, ומגיבה מיד ("כיוון חדש!", "דומה מדי לפתרון 1", "וואו, לא חשבנו על זה!").
בסוף מוצג פרופיל חשיבה אישי והשוואה אנונימית למשתמשים אחרים.

## מסמכים

- [PLAN.md](PLAN.md) — תוכנית העבודה ומצב ההתקדמות
- [DECISIONS.md](DECISIONS.md) — יומן ההחלטות

## טכנולוגיות

TypeScript · React + Vite · CodeMirror 6 · acorn · Web Worker · Recharts · Supabase · Vitest · Vercel

## הרצה

הכול רץ ב-Docker, ואין צורך להתקין Node במחשב. Docker Desktop צריך לפעול.

```
docker compose run --rm app npm ci   # התקנת ספריות (פעם ראשונה, ואחרי כל שינוי ב-package.json)
docker compose up -d                 # שרת פיתוח: http://localhost:5173
docker compose run --rm app npm test # הרצת הבדיקות
docker compose down                  # עצירה
```

הוספת ספרייה: `docker compose run --rm app npm install <name>`

## נתונים: Supabase

בלי מפתחות האתר עובד כרגיל: הוא לא שומר, וסעיף הקהילה בפרופיל מציג "השוואה לקהילה תופיע כשהאתר יעלה לאוויר".
מה נשמר ולמה: החלטות 64–67 ב-[DECISIONS.md](DECISIONS.md).

### 1. פתיחת פרויקט
1. נכנסים ל-[supabase.com](https://supabase.com) ← **New project**.
2. בוחרים שם (למשל `four-ways`), סיסמה למסד הנתונים (שומרים אותה), ואזור קרוב (למשל Frankfurt).

### 2. הרצת הסכמה
1. בלוח הבקרה: **SQL Editor** ← **New query**.
2. מדביקים את כל התוכן של [`supabase/schema.sql`](supabase/schema.sql) ולוחצים **Run**.
3. בודקים ב-**Table Editor** שנוצרו הטבלאות `results` ו-`reports` והתצוגה `community_stats`.

אפשר להריץ את הקובץ שוב אחרי שינוי: הוא לא מוחק נתונים.

### 3. משתני סביבה מקומיים
1. בלוח הבקרה: **Project Settings** ← **API** (או **API Keys**). מעתיקים את **Project URL** ואת המפתח הציבורי (**anon public**, או **publishable** בפרויקטים חדשים).
2. מעתיקים את `.env.example` ל-`.env.local` וממלאים:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```
3. מפעילים מחדש את שרת הפיתוח: `docker compose down` ואז `docker compose up -d`.

`.env.local` לא נכנס ל-git (`.gitignore`). המפתח הציבורי בטוח לדפדפן: ההרשאות נאכפות ב-RLS. **לעולם לא** שמים בקוד או ב-Vercel את המפתח `service_role` (או `secret`).

### 4. איפה רואים את הנתונים
- **Table Editor** ← `results`: שורה לכל משתמש שסיים. העמודה `result` מכילה את כל המסלול (קוד, ניסיונות, הסברים), והעמודות האחרות הן סיכום לשאילתות.
- **Table Editor** ← `reports`: דיווחי "המערכת טעתה כאן". `result_id` מצביע על השורה של אותו אתגר ב-`results`.
- **SQL Editor**, למשל:
  ```sql
  select archetype, count(*) from results group by archetype;
  select r.note, r.code, r.verdict from reports r order by created_at desc;
  select * from community_stats;
  ```

לוח הבקרה רץ כבעלים ועוקף את RLS. הדפדפן (anon) יכול רק להוסיף שורות ולקרוא את `community_stats`.

**על IP:** הטבלאות לא שומרות IP, מייל או שם. אבל Supabase שומר כברירת מחדל לוגים של בקשות API (כולל כתובת IP) ב-**Logs**, לזמן מוגבל לפי התוכנית (בתוכנית החינמית — כיום יום אחד). גם Vercel שומר לוגים של בקשות. אלה לוגים של התשתית, ולא חלק מהנתונים של האתר.

## פריסה: Vercel

1. נכנסים ל-[vercel.com](https://vercel.com) ← **Add New** ← **Project**, ומייבאים את המאגר מ-GitHub.
2. Vercel מזהה Vite. ההגדרות כבר ב-[`vercel.json`](vercel.json): build `npm run build`, output `dist`, ו-rewrite של כל נתיב ל-`index.html`.
3. לפני **Deploy**: **Environment Variables** ← מוסיפים `VITE_SUPABASE_URL` ו-`VITE_SUPABASE_ANON_KEY` (ל-Production ול-Preview).
4. **Deploy**. שינוי במשתנים נכנס לתוקף רק אחרי פריסה מחדש (**Deployments** ← **Redeploy**).

תוכנית **Hobby** של Vercel מיועדת לשימוש אישי ולא מסחרי. לשימוש מסחרי צריך תוכנית Pro.
