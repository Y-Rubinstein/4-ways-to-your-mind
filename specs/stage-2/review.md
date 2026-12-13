# Code review — שלב 2 (commit b326d31)

סטטוס: **תוקן** (כל 11 הממצאים, יחד עם החלטה 50 — בחירת המשתמש בעבודה עם AI — והחלטה 51).

| # | חומרה | קובץ:שורה | הבעיה | תרחיש | תיקון | מה נעשה |
|---|---|---|---|---|---|---|
| 1 | 🔴 | Challenge.tsx:30,36 | `ownCode()` כולל קוד מניסיונות שנפסלו כ-AI | הדבקה ← פסילה ← אותה הדבקה שוב ← מתקבל | לבנות רק מניסיונות `verdict.kind !== 'ai'` | ✅ `ownCode()` עבר ל-`state.ts`, בלי ניסיונות `withdrawn` ובלי קוד `aiDeclared`. בדיקות: `state.test.ts`, `App.test.tsx` |
| 2 | 🔴 | CodeEditor.tsx:83 | ניקוי הטיוטה נכנס להיסטוריית undo | פסילה ← Ctrl+Z ← הקוד חוזר ← מתקבל | `Transaction.addToHistory.of(false)` | ✅ הניקוי מבחוץ עם `addToHistory.of(false)`. גם redo שמחזיר קטע מודבק מסומן כחשוד. בדיקה: `CodeEditor.test.tsx` |
| 3 | 🔴 | integrity.ts:42,49 + Challenge.tsx:38 | טקסט מודבק שנמחק נכנס ל-`ownText` | הדבקה ← Ctrl+A, Delete ← הדבקה ← לא נחשד | `ownText` צובר רק הוספות שלא נחשדו | ✅ טקסט שנמחק נזקף ל-`ownText` רק מטיוטה לא חשודה. מטיוטה חשודה או מוצהרת כ-AI הוא נרשם ב-`foreign`. בדיקות: `integrity.test.ts`, `App.test.tsx` |
| 4 | 🔴 | Slot.tsx:102 + state.ts:140,162 | `hintsBefore` נלקח אחרי ה-await; "רמז" פעיל בזמן בדיקה | רמז בזמן בדיקה ← פתרון נרשם "אחרי רמז" (מעוות החלטה 34) | לצלם hints ו-now() בלחיצה; להשבית רמז ב-busy | ✅ `AttemptInput.hintsBefore` ו-`clickedAt` נלקחים בלחיצה. "רמז" עם `aria-disabled` ונחסם ב-handler בזמן בדיקה או כשהשאלה פתוחה. בדיקות: `state.test.ts`, `App.test.tsx` |
| 5 | 🟡 | Challenge.tsx:59-60 | זמנים נמדדים אחרי ה-await | כל ניסיון מקבל עד 1000ms נוספים | `clickedAt = now()` לפני ה-await | ✅ `clickedAt` נלקח בלחיצה ומועבר ל-`recordAttempt` ול-`checkNudge` |
| 6 | 🟡 | Challenge.tsx:105-108 | "סיימתי" פעיל בזמן בדיקה | הניסיון האחרון חסר ב-ChallengeResult | להשבית ב-busy או לחכות ל-promise | ✅ "סיימתי" לא נחסם: הוא מחכה לבדיקה שרצה (`running`) ובונה את התוצאה מהמצב העדכני (`stateRef`). בדיקה: `App.test.tsx` |
| 7 | 🟡 | integrity.ts:42,49 | התרעת שווא: Backspace ואז Ctrl+Z | משתמש ישר נפסל כ-AI | לדלג על `tr.isUserEvent('undo'/'redo')` | ✅ CodeMirror מסמן `history: true` לפי `isUserEvent('undo'/'redo')`, וה-textarea לפי `inputType`. המעקב לא סופר אותם, אלא אם הם מחזירים קטע חשוד. בדיקות: `integrity.test.ts`, `CodeEditor.test.tsx`, `App.test.tsx` |
| 8 | 🟡 | Slot.tsx:60-83,14 | אזור aria-live נבנה מחדש עם התוכן | "כיוון חדש!" לא מוקרא | אזור status אחד קבוע ב-Challenge | ✅ `role="status"` אחד וקבוע ב-Challenge. המשוב הגלוי במשבצת בלי role. גם "ההסבר נשמר" מוכרז שם. בדיקה: `App.test.tsx` |
| 9 | 🟡 | Slot.tsx:97-99 | פוקוס הולך לאיבוד אחרי בדיקה | משתמש מקלדת נתקע ב-body | פוקוס לעורך של המשבצת החדשה; `aria-disabled` | ✅ `focusToken` מעביר פוקוס לעורך של המשבצת החדשה, ואחרי "להחליף פתרון" או סגירת ההצעה — לעורך הנוכחי. השאלה מקבלת פוקוס כשהיא נפתחת. "בדיקה" ו"רמז" עם `aria-disabled` ב-busy. בדיקות: `CodeEditor.test.tsx`, `App.test.tsx` |
| 10 | 🔵 | Challenge.tsx:44 | (לא ודאי) הגנה מלחיצה כפולה דרך state ולא ref | ניסיון נרשם פעמיים | `useRef` inFlight | ✅ `inFlight` ref. בדיקה: לחיצה כפולה נרשמת פעם אחת |
| 11 | 🔵 | Slot.tsx:14-18 | הודעה זהה פעמיים לא מוקראת | פסילת AI כפולה בלי הכרזה | `key={history.length}` | ✅ לכל הכרזה מזהה עולה (`key`), כך שהודעה זהה נכנסת כצומת חדש ומוקראת. בדיקה: `App.test.tsx` |

**עוד:** כללי `raw-stats` שכבר לא היו בשימוש נמחקו מ-`challenge.css`. `raw-solutions` ו-`raw-level` נשארו, כי הפרופיל משתמש בהם.

**לבדיקה במכשיר:** IME במובייל (Gboard) עלול להחליף מילה שלמה בכל הקשה ולהיראות כקצב לא אנושי. אחרי החלטה 50 התוצאה היא שאלה ולא פסילה, אבל עדיין כדאי לבדוק.
