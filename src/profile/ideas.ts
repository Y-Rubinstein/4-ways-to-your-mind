// שכבת רעיון מעל המשפחות (החלטה 46). המשפחות לא משתנות, ולכן "דומה מדי" לא מושפע.
// רעיון = מה עושים; משפחה = באיזה כלי. אותו רעיון בכלים שונים הוא סימן להכללה.
import type { FamilyId } from '../engine/families';

export type IdeaId = 'pair-constant' | 'lookup' | 'representation' | 'cycle' | 'function-symmetry' | 'breakthrough';

export interface Idea {
  readonly id: IdeaId;
  readonly name: string;
  /** הרעיון כפועל, לשילוב במשפט: "לקחת רעיון אחד — X — ...". */
  readonly phrase: string;
}

export const IDEAS: readonly Idea[] = [
  { id: 'pair-constant', name: 'הוצאה מתוך קבוע הזוג', phrase: 'להוציא את x מתוך קבוע שבנוי משני המספרים' },
  { id: 'lookup', name: 'טבלת חיפוש', phrase: 'לשמור את התשובה מראש ולשלוף אותה' },
  { id: 'representation', name: 'שינוי ייצוג', phrase: 'לכתוב את המספר אחרת ולשנות בו ספרה' },
  { id: 'cycle', name: 'מחזוריות', phrase: 'לסובב את המספרים במעגל' },
  { id: 'function-symmetry', name: 'פונקציה וסימטריה', phrase: 'למצוא פונקציה שסימטרית סביב הזוג' },
  { id: 'breakthrough', name: 'פורץ דרך', phrase: 'ללכת בשביל שעוד לא סומן' },
];

export const IDEA_OF: Readonly<Record<FamilyId, IdeaId>> = {
  'constant-sum': 'pair-constant',
  'constant-product': 'pair-constant',
  'xor-bits': 'pair-constant',
  complement: 'pair-constant',
  mapping: 'lookup',
  'array-index': 'lookup',
  'digit-sum': 'representation',
  'binary-digit-flip': 'representation',
  modulo: 'cycle',
  'math-functions': 'function-symmetry',
  breakthrough: 'breakthrough',
};

const IDEA_BY_ID: ReadonlyMap<IdeaId, Idea> = new Map(IDEAS.map((i) => [i.id, i]));

export function getIdea(id: IdeaId): Idea {
  const idea = IDEA_BY_ID.get(id);
  if (!idea) throw new Error(`רעיון לא מוכר: ${id}`);
  return idea;
}

export function ideaOf(family: FamilyId): Idea {
  return getIdea(IDEA_OF[family]);
}

/**
 * האם פתרון חדש ממשפחה `family` ממשיך רעיון שכבר הופיע בכלי אחר.
 * פורץ דרך לא נחשב רעיון משותף: שני פתרונות שלא זוהו לא בהכרח קשורים.
 */
export function continuesIdea(family: FamilyId, previous: readonly FamilyId[]): boolean {
  const idea = IDEA_OF[family];
  if (idea === 'breakthrough') return false;
  return previous.some((f) => f !== family && IDEA_OF[f] === idea);
}
