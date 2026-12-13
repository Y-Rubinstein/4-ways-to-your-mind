// גלריית "הדרכים שלא חשבת עליהן": לכל משפחה — רעיון קצר והסבר למה הדוגמה עובדת.
// הדוגמאות עצמן מגיעות מ-families.ts; כאן רק התיאורים (החלטה 44).
import { LEVELS, getFamily, type FamilyId, type GroupId } from '../engine/families';

type CoreFamilyId = Exclude<FamilyId, 'breakthrough'>;

export interface GalleryText {
  readonly idea: string;
  readonly explain: string;
}

export const GALLERY_TEXTS: Readonly<Record<CoreFamilyId, GalleryText>> = {
  'constant-sum': {
    idea: 'שני המספרים מסתכמים ל-12.',
    explain: '5 + 7 = 12, ולכן 12 פחות אחד מהם הוא תמיד השני. 12 − 5 = 7, ו-12 − 7 = 5.',
  },
  'constant-product': {
    idea: 'שני המספרים מוכפלים ל-35.',
    explain: '5 × 7 = 35, ולכן 35 חלקי אחד מהם הוא השני. 35 ÷ 5 = 7, ו-35 ÷ 7 = 5.',
  },
  modulo: {
    idea: 'שארית החלוקה מסובבת את המספרים במעגל.',
    explain: '(5 + 2) % 4 = 3, ועוד 4 זה 7. ‏(7 + 2) % 4 = 1, ועוד 4 זה 5. המודולו "מגלגל" את 7 חזרה להתחלה.',
  },
  'digit-sum': {
    idea: 'סכום הספרות של מספר שנבחר בקפידה.',
    explain: '30 − 5 = 25, ו-2 + 5 = 7. ‏30 − 7 = 23, ו-2 + 3 = 5. מפרקים לספרות ומחברים אותן.',
  },
  'math-functions': {
    idea: 'פונקציה מתמטית מוכנה שעושה את העבודה.',
    explain: 'למשל Math.abs(x − 12): המרחק של 5 מ-12 הוא 7, והמרחק של 7 מ-12 הוא 5. גם cos ו-sqrt יכולים להשתתף במשחק.',
  },
  'xor-bits': {
    idea: 'XOR הופך בדיוק את הביטים שבהם 5 ו-7 שונים.',
    explain: '5 = 101 ו-7 = 111. ההבדל הוא הביט האמצעי, 010, כלומר 2. ‏x ^ 2 הופך אותו, וכך 5 ↔ 7.',
  },
  'binary-digit-flip': {
    idea: 'כותבים את המספר בבינארית ומחליפים ספרה.',
    explain: 'x.toString(2) נותן "101" או "111". מחליפים את הספרה האמצעית וממירים חזרה עם parseInt(..., 2).',
  },
  mapping: {
    idea: 'טבלה קטנה: לכל קלט, הפלט שלו.',
    explain: 'אובייקט שבו המפתח 5 מצביע על 7 והמפתח 7 מצביע על 5. בלי חשבון בכלל, רק שליפה.',
  },
  'array-index': {
    idea: 'רצף שבו 5 ו-7 החליפו מקום, ו-x הוא המיקום.',
    explain: 'במחרוזת "1234765" התו במקום x − 1 הוא התשובה: במקום 4 יושב 7, ובמקום 6 יושב 5.',
  },
  complement: {
    idea: 'מתחילים מהזוג ומסלקים את מה שקיבלנו.',
    explain: '"57".replace(x, "") מוחק את x מהמחרוזת, ומה שנשאר הוא השני. אותו רעיון עם Set ו-delete.',
  },
};

export interface GalleryItem {
  readonly family: FamilyId;
  readonly group: GroupId;
  readonly name: string;
  readonly example: string;
  readonly idea: string;
  readonly explain: string;
}

/** הדוגמה הראשונה של המשפחה לפי סדר הרמות. */
function firstExample(id: FamilyId): string {
  const { examples } = getFamily(id);
  for (const level of LEVELS) {
    const example = examples[level.id];
    if (example) return example;
  }
  return '';
}

export function galleryItems(unused: readonly FamilyId[]): GalleryItem[] {
  return unused
    .filter((id): id is CoreFamilyId => id !== 'breakthrough')
    .map((id) => {
      const family = getFamily(id);
      return { family: id, group: family.group, name: family.name, example: firstExample(id), ...GALLERY_TEXTS[id] };
    });
}
