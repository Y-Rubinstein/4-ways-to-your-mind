# סקירת קריאות וניקיון (HEAD 76f0a4c)

סטטוס: **תוקן** (לא נשמר ב-commit). 640 ← 638 בדיקות (נמחקו רק הבדיקות של `BREAKER_QUESTIONS` ושל `unusedFamilies`). הבאנדל הראשי: 1,118 ← 308 kB.
- קריאות 1: כל ההפניות ל-42–53 ב-src/engine (כולל הבדיקות) נבדקו מול DECISIONS. כולן היו במספור הישן, ועודכנו ל-52–63. texts.ts כבר היה נכון.
- קריאות 2: הוסרו או עודכנו ההערות ב-profile.ts, summary.ts, fixtures.ts (גם ה-cast המיותר) ו-insights.ts. "(סקירה, ממצא N)" בקוד מפנה עכשיו ל-specs/stage-2/review.md (בבדיקות לא שונה).
- קריאות 3: נמחקו `classifyByStructure`, `classifyByKeywords`, `isConst`, ה-re-exports, `unusedFamilies`, `originality` והבדיקות שלהם. ה-re-export ב-prizes.ts שימש את prizes.test.ts, ולכן הבדיקה מייבאת עכשיו מ-state.ts.
- קריאות 4: `secondaryOf` הוסר. `=== true` ו-`?? []` הוסרו בפרופיל. `?? []` על `prizeChoices` ב-insights.ts נשאר, כי יש בדיקה לתוצאה ישנה בלי השדה.
- קריאות 5: `isWithdrawn` (state.ts), `hintGroup` (hints.ts), `isCoded` (profile.ts), `getIdea` (ideas.ts), `CORE_GROUPS` (families.ts), `TOLERANCE` (fingerprint.ts), `COUNT_WORDS` (profile/texts.ts, משמש גם את headlines).
- קריאות 6: `.words-quote` רק ב-profile.css. `.raw-solutions` עבר ל-profile.css. שני הסעיפים של "אסביר במילים" אוחדו. `prizes-sub` הפך ל-`section-sub`.
- קריאות 7: הטקסטים של Welcome, Challenge, Slot ו-bits עברו ל-`UI_TEXTS`, בלי שינוי נוסח. טקסט עם מספרים מודגשים מוצג דרך `RichText`.
- קריאות 8: `updatePrizeChoices(choices: readonly PrizeChoice[] | undefined)`. client.test.ts מעביר עכשיו בחירות אמיתיות במקום מחרוזות. הערות באנגלית בקבצי TS בעברית תורגמו.
- החלטות: DesignPreview, `?design` וה-CSS שלה נמחקו. `leadGroup` מחושב פעם אחת ב-Profile. "נפסל" קיבל שמות ברורים: `ENGINE_REJECTED_KINDS`, `FAILURE_RESPONSE_KINDS`, ותיעוד של `failuresBefore`. הספים עוברים כפרמטרים לטקסטים של עיתוי הרמז. `useChallengeController` ו-ExplainInWords.tsx פוצלו, ו-`planWords` הוא פונקציה טהורה ב-templates.ts. שמות: `SolutionSummary`, `withoutAi`, `selfWrittenCode`, `isSelfWrittenAttempt`. "כיוון חדש!" ו"וואו" נלקחים מ-engine/texts.ts. `wordSlotsUsed` ו-`BREAKER_QUESTIONS` נמחקו.
- דולג: השינוי `accepted` מול `solutions`, כי שני השדות נשמרים (ההתקדמות המקומית ו-Supabase).
- יעילות 1: CodeEditor ו-Challenge נטענים ב-`preloadedLazy`. ההורדה מתחילה מיד, ואם המודול כבר נטען אין השהיה, ולכן הבדיקות הסינכרוניות עובדות. supabase-js נטען ב-dynamic import, והמזהים נלקחים לפני ה-await. בנוסף: run.ts מפריד את טיפוסי ההרצה, כך ש-acorn יצא מהבאנדל הראשי.
- יעילות 2–8: `CommunityPanel` ב-memo. `inspect()` ו-`classify(…, prepared)`, וה-Worker עדיין מריץ `checkRules`. `buildInsights({ profile })`. `recordEdit` מקבל טקסט עצל, ו-`known` נבנה רק לקטע גדול. `find` עם אינדקס. קבועים עם שם. בדיקות null במקום `!`.
- פתוח: DECISIONS.md, החלטה 40, עדיין אומרת ש-App.css נשאר בשביל `?design`. כדאי לרשום החלטה חדשה עם `/decision`.

**הערכה:** הלוגיקה מסודרת וטהורה. הבעיה היא שאריות מהסבבים המקבילים: מספרי החלטות שגויים בהערות המנוע, לוגיקה משוכפלת בין profile/insights/components, ותצוגת העיצוב של שלב 0.

## תיקונים בטוחים (בלי שינוי התנהגות)
1. **מספרי החלטות בהערות של src/engine:** הפניות ל-42–53 צריכות להיות 52–63 (מוספרו מחדש במיזוג, commit b2a6e30). קבצים: analyze.ts, classifier.ts, keywords.ts, runner.ts, execute.ts, form.ts, normalize.ts, flow.ts, rules.ts, similarity.ts, features.ts, cases.ts, cases.breaker.ts. texts.ts:21 כבר נכון (55). לבדוק כל הפניה מול DECISIONS.
2. **הערות לא עדכניות:** profile.ts:120 ("יחושב בשלב 4"), summary.ts:61-63, fixtures.ts:41,55 ("שדות שיתווספו בעתיד"), insights.ts:39 ("הצעות להחלטה" — אושרו בהחלטה 75). "(סקירה, ממצא N)" ← הפניה ל-specs/stage-2/review.md.
3. **קוד מת:** `classifyByStructure` (classifier.ts:27-30), `classifyByKeywords` (keywords.ts:100-102), `isConst` (normalize.ts:269-271), re-exports לא בשימוש (analyze.ts:12, prizes.ts:8, insights.ts:11). `unusedFamilies` ו-`originality: null` ב-Profile (שאריות של הגלריה ושל שלב 4) + הבדיקות שלהם.
4. **הגנות מיותרות:** `secondaryOf` ב-profile.ts:145-150 (cast ל-unknown; המנוע כבר מחזיר secondaryFamily מוקלד), `?? []` / `=== true` על שדות לא אופציונליים.
5. **איחוד במקור אחד:** `isWithdrawn` (state.ts), `hintGroup` (hints.ts), `isCoded(s)` (profile.ts; היום בחמישה מקומות), `getIdea(id)` (ideas.ts), `CORE_GROUPS` (families.ts), `TOLERANCE` (fingerprint.ts), `COUNT_WORDS` (profile/texts.ts).
6. **CSS:** `.words-quote` מוגדר פעמיים (challenge.css:356, profile.css:493) — להשאיר את ערכי profile.css; `.raw-solutions` לעבור ל-profile.css; לאחד את שני סעיפי "Explain in words"; `prizes-sub` ← `section-sub`.
7. **טקסטים ב-JSX** (Welcome.tsx, Challenge.tsx, Slot.tsx, bits.tsx) ← קבצי texts.ts, בלי שינוי נוסח.
8. **טיפוסים והערות:** `updatePrizeChoices(choices: unknown)` ← `readonly PrizeChoice[]`; הערות באנגלית בקבצים שכתובים בעברית ← עברית.

## דורש החלטה
- **DesignPreview ו-`?design`:** למחוק עם ה-CSS שלה (App.css:448-582 בערך), או לבנות מהרכיבים האמיתיים. היא נגישה בייצור ומשכפלת רכיבים עם נתונים לא עדכניים.
- **"הקבוצה המובילה" פעם אחת** ב-Profile (`leadGroup`) — היום מחושבת שלוש פעמים (profile.ts:257, headlines.ts:36, ProfileScreen.tsx:280).
- **טקסטים כפולים:** `Verdict.message` של accepted מול `UI_TEXTS.titles`; מקום משותף לטקסטים של challenge ו-profile.
- **הגדרה אחת ל"נפסל"/"כישלון"** — `REJECTED_KINDS`, `FAILURE_KINDS`, `failuresBefore` שונים זה מזה; איחוד ישנה ספירות.
- **ספים כפרמטרים בטקסטי התובנות** (insights.texts.ts:60,65).
- **פיצול Challenge.tsx** (hook בשם `useChallengeController`) ו-**Slot.tsx** (ExplainInWords לקובץ משלו, `planWords` טהורה).
- **שמות:** `SolutionInsight` ← `SolutionSummary`; `accepted` מול `solutions`; שלוש משמעויות של "own". שינוי שם של שדה שנשמר ב-Supabase שובר תאימות.
- **עזרים שמשמשים רק בבדיקות:** `wordSlotsUsed` (שארית של מגבלה שבוטלה בהחלטה 71), `withPrizeChoices`, `familiesOf`, `BREAKER_WORKER_ONLY`, `BREAKER_QUESTIONS` (ריק).

## החלטות המשתמש על "דורש החלטה" (אושרו לפי ההמלצות)
- DesignPreview ו-`?design`: למחוק, יחד עם ה-CSS שלה.
- `leadGroup`: לחשב פעם אחת ב-Profile.
- "נפסל": להשאיר שלוש הגדרות נפרדות, ולתת לכל אחת שם ברור. בלי איחוד.
- ספים: להעביר כפרמטרים לטקסטי התובנות.
- פיצול: `useChallengeController` מתוך Challenge.tsx. `ExplainInWords` לקובץ משלו, ו-`planWords` כפונקציה טהורה.
- שמות: לשנות רק שמות פנימיים. שמות של שדות שנשמרים (ChallengeResult, Supabase) לא משתנים.
- "כיוון חדש!": מקור אחד. הממשק לוקח את הטקסט מהמנוע.
- למחוק את `wordSlotsUsed` ואת `BREAKER_QUESTIONS`. להשאיר את `familiesOf`.

# סקירת יעילות (HEAD be413cb)

## תיקונים בטוחים
1. **באנדל של 1.1MB:**
   - `CodeEditor` ב-lazy בתוך env.tsx, עטוף ב-Suspense ב-Slot.
   - `Challenge` ב-lazy ב-App.tsx.
   - supabase-js ב-dynamic import ב-client.ts. את `currentSessionId()` ואת `sessionId = null` לשמור סינכרוניים לפני ה-await.
2. `CommunityPanel` ב-`memo`, כדי שלא ירונדר מחדש בכל פתיחת כרטיס פרס.
3. המנוע מפענח ומנרמל פעמיים ב-main thread:
   - `inspect()` אחד ב-rules.ts.
   - `classify` מקבל את `normalized` ואת `flow` מבחוץ.
   - את ה-`checkRules` שב-Worker להשאיר (החלטה 54).
4. `buildInsights` מקבל `profile` אופציונלי.
5. `recordEdit`: לבנות את `known` רק בענף `isChunk`. `ownCode` עובר כ-thunk.
6. `insights.ts`: להחליף את `slice().find` בתוך הלולאה ב-`find((a, j) => j > i && ...)`.
7. מספרי קסם ב-insights.ts (400; 0.3 / 0.4 + 0.1*count) ← קבועים עם שם.
8. הנחות `!`:
   - Slot.tsx: `buildCode(...)!` ← בדיקת null.
   - headlines.ts: `find(...)!` ← fallback מפורש.

## דורש החלטה (פתוח)
- `runAttempt` בלי `catch`: צריך להחליט מה המשתמש רואה כשיש תקלה פנימית במנוע.
- `ProfileScreen` ב-lazy: לא לפצל כרגע. הפרופיל יכול להיות המסך הראשון אחרי רענון.
