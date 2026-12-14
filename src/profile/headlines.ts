// כותרת הסיכום בראש הפרופיל (החלטה 70): משפט אחד שנבנה מתבנית לפי המסלול.
// הנושא של המשפט הוא "החשיבה" ולא האדם, ולכן הנוסח זהה לזכר ולנקבה (החלטה 45).
// התבנית הראשונה שמתאימה מנצחת, ולכן הסדר ברשימה הוא סדר העדיפות.
import { getFamily, type GroupId } from '../engine/families';
import type { Profile } from './profile';
import { COUNT_WORDS, GROUP_WORLD } from './texts';

export type HeadlineId =
  | 'blank' | 'tried' | 'conductor' | 'all-words' | 'some-ai' | 'some-words' | 'breakthrough' | 'transfer'
  | 'stopped-own' | 'stopped' | 'quick' | 'persistent' | 'struggle' | 'independent' | 'jumper' | 'digger'
  | 'single' | 'default';

export interface HeadlineTemplate {
  readonly id: HeadlineId;
  readonly when: (p: Profile) => boolean;
  readonly text: (p: Profile) => string;
}

/** הנושא של המשפט לפי הקבוצה של הפתרון הראשון שלך (לא של ה-AI). */
const MIND: Readonly<Record<GroupId, string>> = {
  math: 'חשיבה מתמטית',
  bool: 'חשיבה בינארית',
  struct: 'חשיבה מבנית',
  break: 'חשיבה מחוץ למפה',
};

const FEM = ['', 'אחת', 'שתיים', 'שלוש', 'ארבע'];
const ALL_OF = ['', 'והיא', 'ושתיהן', 'ושלושתן', 'וארבען'];

const ways = (n: number) => (n === 1 ? 'דרך אחת' : `${n === 2 ? 'שתי' : FEM[n]} דרכים`);
const tools = (n: number) => (n === 1 ? 'כלי אחד' : `${COUNT_WORDS[n]} כלים`);
const groups = (n: number) => (n === 1 ? 'קבוצה אחת' : `${n === 2 ? 'שתי' : FEM[n]} קבוצות`);
const someOf = (k: number) => `${FEM[k]} מהן`;

/**
 * הקבוצה של הפתרון הראשון שאינו AI, גם אם הוא פורץ דרך ("מחוץ למפה") — החלטה 70.
 * שונה בכוונה מ-`leadGroup` (הארכיטיפ), שמעדיף את פתרון הליבה הראשון (החלטה 42).
 */
function mind(p: Profile): string {
  const group = p.solutions.find((s) => !s.aiDeclared)?.group;
  return group ? MIND[group] : 'חשיבה';
}

const n = (p: Profile) => p.solutions.length;
const stopped = (p: Profile) => p.persistence.gaveUp !== null && n(p) > 0;

/** העולם שהרעיון "התגלגל" אליו: הקבוצה של הכלי האחרון ברעיון, אם היא שונה מהקבוצה של הכלי הראשון. */
function rolledInto(p: Profile): GroupId | null {
  const groupsOfIdea = p.ideaTransfers[0].families.map((f) => getFamily(f).group);
  const first = groupsOfIdea[0];
  for (let i = groupsOfIdea.length - 1; i > 0; i--) if (groupsOfIdea[i] !== first) return groupsOfIdea[i];
  return null;
}

export const HEADLINE_TEMPLATES: readonly HeadlineTemplate[] = [
  {
    id: 'blank',
    when: (p) => n(p) === 0 && p.persistence.attempts === 0,
    text: () => 'דף חלק: עוד לא נכתבה כאן שורה, והאתגר לא בורח לשום מקום.',
  },
  {
    id: 'tried',
    when: (p) => n(p) === 0,
    text: (p) => {
      const a = p.persistence.attempts;
      return `${a === 1 ? 'ניסיון אחד' : `${a} ניסיונות`} ועוד אין דרך: הסימונים כבר על המפה.`;
    },
  },
  {
    id: 'conductor',
    when: (p) => p.ai.solutions === n(p),
    text: (p) => `ניצוח על כלים: ${ways(n(p))}, והשרביט אצלך.`,
  },
  {
    id: 'all-words',
    when: (p) => p.wordsCount === n(p),
    text: (p) => `רעיונות בלי תחביר: ${ways(n(p))} במילים, ${ALL_OF[n(p)]} שלך.`,
  },
  {
    id: 'some-ai',
    when: (p) => p.ai.solutions > 0,
    text: (p) => `${mind(p)} עם עוזר צמוד: ${ways(n(p))}, ${someOf(p.ai.solutions)} בעבודה משותפת.`,
  },
  {
    id: 'some-words',
    when: (p) => p.wordsCount > 0,
    text: (p) => `${mind(p)} שמדברת עברית: ${ways(n(p))}, ${someOf(p.wordsCount)} במילים.`,
  },
  {
    id: 'breakthrough',
    when: (p) => p.badges.includes('breakthrough'),
    text: (p) => (n(p) === 1
      ? 'שביל שלא היה על המפה: דרך אחת, והיא חדשה גם לנו.'
      : `שביל שלא היה על המפה: ${ways(n(p))}, ואחת מהן חדשה גם לנו.`),
  },
  {
    id: 'transfer',
    when: (p) => p.ideaTransfers.length > 0,
    text: (p) => {
      const k = p.ideaTransfers[0].families.length;
      const into = rolledInto(p);
      return into
        ? `${mind(p)} שהתגלגלה ל${GROUP_WORLD[into]}: רעיון אחד, ${tools(k)}.`
        : `${mind(p)} שמחפשת זוויות: רעיון אחד, ${tools(k)}.`;
    },
  },
  {
    id: 'stopped-own',
    when: (p) => stopped(p) && p.independence.total === n(p) && p.independence.alone === n(p),
    text: (p) => `${mind(p)} שיודעת מתי לעצור: ${ways(n(p))}, ${ALL_OF[n(p)]} שלך לגמרי.`,
  },
  {
    id: 'stopped',
    when: stopped,
    text: (p) => `${mind(p)} באמצע הדרך: ${ways(n(p))}, והשאר לפעם הבאה.`,
  },
  {
    id: 'quick',
    when: (p) => n(p) >= 2 && p.pace.quick === n(p),
    text: (p) => `${mind(p)} על טורבו: ${ways(n(p))}, כל אחת בפחות מדקה.`,
  },
  {
    id: 'persistent',
    when: (p) => p.badges.includes('persistent'),
    text: (p) => `${mind(p)} שלא מרפה: ${ways(n(p))}, ואחת מהן הגיעה אחרי מאבק של ממש.`,
  },
  {
    id: 'struggle',
    when: (p) => n(p) >= 2 && p.pace.struggle === n(p),
    text: (p) => `שום דבר לא בא בקלות: ${ways(n(p))}, ${ALL_OF[n(p)]} הגיעו בעבודה קשה.`,
  },
  {
    id: 'independent',
    when: (p) => p.badges.includes('independent'),
    text: (p) => `${mind(p)} בלי גלגלי עזר: ${ways(n(p))}, ואף רמז.`,
  },
  {
    id: 'jumper',
    when: (p) => p.transitions.style === 'jumper' && p.breadth.count === 3,
    text: (p) => `קפיצות בין עולמות: ${ways(n(p))}, שלוש קבוצות.`,
  },
  {
    id: 'digger',
    when: (p) => n(p) >= 2 && p.breadth.count === 1,
    text: (p) => `${mind(p)} שחופרת לעומק: ${ways(n(p))}, כולן מאותו עולם.`,
  },
  {
    id: 'single',
    when: (p) => n(p) === 1,
    text: (p) => `${mind(p)}, צעד ראשון: דרך אחת, והיא כבר על המפה.`,
  },
  {
    id: 'default',
    when: () => true,
    text: (p) => `${mind(p)} בדרך משלה: ${ways(n(p))}, ${groups(Math.max(1, p.breadth.count))}.`,
  },
];

/** התבנית האחרונה, 'default', מתאימה תמיד. */
const DEFAULT_TEMPLATE = HEADLINE_TEMPLATES[HEADLINE_TEMPLATES.length - 1];

export function headlineTemplate(p: Profile): HeadlineTemplate {
  return HEADLINE_TEMPLATES.find((t) => t.when(p)) ?? DEFAULT_TEMPLATE;
}

/** משפט אחד, מעל התיאור. */
export function summaryHeadline(p: Profile): string {
  return headlineTemplate(p).text(p);
}
