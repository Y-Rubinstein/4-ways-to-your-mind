// מחולל כינויים אקראי: בעל חיים, צבע ומספר (החלטה 14 — בלי שם אמיתי).
// הצבע מתאים במין הדקדוקי לבעל החיים: "ינשוף־כתום", "יונה־כתומה".

type Gender = 'm' | 'f';

const ANIMALS: readonly (readonly [string, Gender])[] = [
  ['ינשוף', 'm'], ['שועל', 'm'], ['צבי', 'm'], ['דוב', 'm'], ['נשר', 'm'],
  ['אריה', 'm'], ['זאב', 'm'], ['איל', 'm'], ['ארנב', 'm'], ['סנאי', 'm'],
  ['קיפוד', 'm'], ['לוויתן', 'm'], ['צב', 'm'], ['גמל', 'm'], ['דולפין', 'm'],
  ['יונה', 'f'], ['נמלה', 'f'], ['דבורה', 'f'], ['חסידה', 'f'], ['צפרדע', 'f'],
  ['תנשמת', 'f'], ['אנפה', 'f'], ['לטאה', 'f'],
];

const COLORS: readonly (readonly [string, string])[] = [
  ['כתום', 'כתומה'], ['ירוק', 'ירוקה'], ['כחול', 'כחולה'], ['סגול', 'סגולה'],
  ['אדום', 'אדומה'], ['צהוב', 'צהובה'], ['לבן', 'לבנה'], ['שחור', 'שחורה'],
  ['אפור', 'אפורה'], ['זהוב', 'זהובה'], ['חום', 'חומה'], ['תכלת', 'תכלת'],
];

/** מקף עברי (U+05BE), כמו בתצוגת העיצוב. */
export const MAQAF = '־';

function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.floor(random() * list.length) % list.length];
}

export function generateNickname(random: () => number = Math.random): string {
  const [animal, gender] = pick(ANIMALS, random);
  const [masc, fem] = pick(COLORS, random);
  const number = 10 + Math.floor(random() * 90);
  return [animal, gender === 'm' ? masc : fem, String(number)].join(MAQAF);
}

/** כינוי חדש ששונה מהנוכחי (לכפתור ההגרלה מחדש). */
export function rerollNickname(current: string, random: () => number = Math.random): string {
  for (let i = 0; i < 20; i += 1) {
    const next = generateNickname(random);
    if (next !== current) return next;
  }
  return generateNickname(random);
}
