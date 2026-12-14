# הליכות פרסונה בדפדפן אמיתי

`walk.mjs` מריץ תרחיש JSON באתר האמיתי, ב-Chromium אמיתי, בלי לכתוב קוד Playwright.
המטרה: לאסוף משוב חוויית משתמש ותוצאות סינתטיות מסוכני "פרסונה".
הסביבה מבודדת: ל-e2e יש `package.json` משלו, וה-`package.json` של האפליקציה לא משתנה.

## הרצה (Docker בלבד)
```
docker compose up -d                                              # שרת האפליקציה חייב לרוץ
docker compose run --rm e2e npm ci                                # פעם ראשונה ואחרי שינוי ב-e2e/package.json
docker compose run --rm e2e node walk.mjs scenarios/demo-breakthrough.json
```
השירות `e2e` פונה לאפליקציה בכתובת `http://app:5173` ברשת של compose (לכן `allowedHosts: ['app']` ב-vite.config.ts).
הוא מוגדר ב-profile בשם `e2e`, ולכן `docker compose up -d` לא מפעיל אותו.

הערה על התמונה: התמונה הרשמית `mcr.microsoft.com/playwright:v1.66.0-noble` חסומה ברשת הזו (NetFree),
ולכן `e2e/Dockerfile` בונה מ-`node:22-bookworm-slim` עם Chromium של Debian. ברשת פתוחה אפשר להחליף את ה-`FROM` לתמונה הרשמית.

## פורמט התרחיש
```json
{ "name": "demo", "viewport": { "width": 1280, "height": 900 }, "steps": [ { "type": "start" } ] }
```
`viewport` הוא `{width, height}` או `"mobile"` (Pixel 7). המשבצות ממוספרות 1–4.

| צעד | שדות | מה קורה |
|---|---|---|
| `start` | `keepNickname` (ברירת מחדל true), `rerolls` | "מתחילים". עם `keepNickname: false` מגרילים כינוי אחר |
| `type` | `slot`, `code`, `delay` (ms, ברירת מחדל 90) | הקלדה אמיתית תו אחרי תו. לא מפעילה את שאלת ההדבקה |
| `paste` | `slot`, `code` | הדבקה בבת אחת (אירוע paste). "בדיקה" אחריה פותחת את השאלה "איך הקוד נוצר?" |
| `check` | `slot` | "בדיקה" ומחכה למשוב או לשאלה |
| `answerPaste` | `choice`: `ai` / `self` / `withdraw`, `slot` (אופציונלי) | תשובה לשאלת ההדבקה |
| `hint` | `slot` | "רמז" |
| `explain` | `slot`, `text` | "אסביר במילים" ושליחת ההסבר |
| `confirmWords` | `yes` (true/false), `option` (ברירת מחדל 0), `slot` | "כן, לזה" או "לא, התכוונתי למשהו אחר" |
| `fillSkeleton` | `values: [...]`, `option`, `slot` | ממלא את השדות בשלד ולוחץ "בדיקה" |
| `wait` | `ms` | המתנה |
| `hideTab` | `ms` | הכרטיסייה מוסתרת (visibilitychange) ואחרי `ms` חוזרת |
| `finish` | | "סיימתי" ומחכה לפרופיל |
| `openPrize` | `index` (מ-1, בין הכרטיסים הסגורים) | פתיחת כרטיס פרס במפתח |
| `screenshot` | `label` | צילום בלבד |

לכל צעד אפשר להוסיף `label`, והוא נכנס לשם הצילום.

## הפלט
`e2e/out/<name>-<timestamp>/`:
- `step-NN-<type>.png` — צילום של כל הדף אחרי כל צעד.
- `log.json` — לכל צעד: הצלחה או שגיאה, זמנים, והטקסט הגלוי (משוב המשבצת, ההכרזה ב-`role=status`, שאלה פתוחה, רמזים, "אסביר במילים"). בסוף: שגיאות מהקונסול וכותרת הפרופיל.
- `profile.txt` — כל הטקסט של מסך הפרופיל.
- `result.json` — ה-`ChallengeResult` מ-localStorage (`four-ways:last-result`).

בנוסף נוספת שורה `{ synthetic: true, persona, at, result }` ל-`e2e/out/results.jsonl`.
צעד שנכשל נרשם (שגיאה וצילום) וההרצה ממשיכה. רק `start` שנכשל עוצר אותה.
בלי `.env.local` אין Supabase: התוצאות נשמרות רק ב-`results.jsonl`.
