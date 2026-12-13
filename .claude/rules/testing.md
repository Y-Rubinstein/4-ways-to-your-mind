---
paths: ["src/**/*.test.ts", "src/**/*.test.tsx", "src/engine/cases*.ts"]
---
# כללי בדיקות

- Vitest עם globals (`test`, `expect`, `describe` בלי import). קומפוננטות: Testing Library, לפי role וטקסט, בלי snapshots.
- בדיקות נגזרות מה-spec ומ-DECISIONS, לא מהמימוש. כל `describe` מציין את מספר ההחלטה או סעיף ה-spec.
- ספריית הפתרונות (`src/engine/cases.ts`): כל מקרה כולל `code`, הסיווג הצפוי (קבוצה, משפחה, רמה) ו-`why` קצר.
- לא מוחקים או מחלישים בדיקה כדי שתעבור. בדיקה שנראית שגויה — עוצרים ומבררים מול ה-spec.
- הרצה: `docker compose run --rm app npm test`.
