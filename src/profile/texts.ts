// טקסטי הפרופיל: ארכיטיפים, תגים ותבניות לתיאור המסלול (החלטות 3, 12, 34, 42, 50).
// הטון: חם, מכבד ומשועשע. לא שיפוטי. פעלים בעבר בגוף שני, שנכתבים אותו דבר לזכר ולנקבה.
import { getFamily, getLevel, type GroupId } from '../engine/families';
import { ideaOf } from './ideas';
import type { ArchetypeId, BadgeId, PaceKind, Profile, TransitionStyle } from './profile';

export interface Archetype {
  readonly emoji: string;
  readonly name: string;
  readonly tagline: string;
}

export const ARCHETYPES: Readonly<Record<ArchetypeId, Archetype>> = {
  mathematician: {
    emoji: '🔢',
    name: 'המתמטיקאי',
    tagline: 'כשביקשו ממך להחליף בין 5 ל-7, היד הלכה קודם למחשבון. בשבילך, כל בעיה היא משוואה שמחכה לפתרון.',
  },
  logician: {
    emoji: '⚡',
    name: 'הלוגיקן',
    tagline: 'ראית 5 ו-7 ומיד שמעת בראש אפסים ואחדים. החשיבה שלך יורדת ישר לרמת הביט.',
  },
  architect: {
    emoji: '🗂️',
    name: 'האדריכל',
    tagline: 'לפני שמחשבים, מסדרים. בנית מבנה שבו התשובה פשוט מחכה במקום שלה.',
  },
  pathfinder: {
    emoji: '✨',
    name: 'פורץ הדרך',
    tagline: 'הצעד הראשון שלך היה במקום שאף אחד מאיתנו לא סימן על המפה.',
  },
  explorer: {
    emoji: '🧭',
    name: 'הסייר',
    tagline: 'הפעם הדרך עוד לא נמצאה, אבל כל ניסיון הוא סימון על המפה. האתגר מחכה לך כשתרצה לחזור.',
  },
  conductor: {
    emoji: '🎼',
    name: 'המנצח',
    tagline:
      'לא ניגנת כל תו בעצמך — ניצחת על התזמורת. ידעת לבקש, לבחור ולהרכיב את מה שהכלים הציעו, ולהגיד את זה בגלוי. גם זו דרך לחשוב.',
  },
};

export interface BadgeText {
  readonly emoji: string;
  readonly name: string;
  readonly detail: string;
}

export const BADGES: Readonly<Record<BadgeId, BadgeText>> = {
  breakthrough: {
    emoji: '✨',
    name: 'פורץ דרך',
    detail: 'מצאת דרך שהמערכת שלנו לא מכירה. וואו, לא חשבנו על זה!',
  },
  brave: {
    emoji: '🦁',
    name: 'אומץ ותעוזה',
    detail: 'ניסית להבריח תנאי בתחפושת. זה לא עבר, אבל מגיע לך כבוד על התעוזה.',
  },
  ai: {
    emoji: '🤖',
    name: 'עבודה עם AI',
    detail: 'בחרת לעבוד יחד עם AI, ואמרת את זה בגלוי. הדרכים האלה נספרות ברוחב, ולא ברמה ובעצמאות.',
  },
  independent: {
    emoji: '🧭',
    name: 'עצמאי לגמרי',
    detail: 'אף רמז לא נחשף. כל מה שכתוב כאן הגיע ממך.',
  },
  persistent: {
    emoji: '🧗',
    name: 'לא מוותר',
    detail: 'באחת המשבצות נפסלת שלוש פעמים ויותר, ובכל זאת הגעת לפתרון.',
  },
  transfer: {
    emoji: '🔁',
    name: 'רעיון אחד, הרבה כלים',
    detail: 'הלבשת את אותו רעיון על כלים שונים. זה בדיוק מה שהכללה עושה.',
  },
};

/** הקבוצה כ"עולם" במשפט: "התחלת ב-X והגעת ל-Y". */
export const GROUP_WORLD: Readonly<Record<GroupId, string>> = {
  math: 'חשבון',
  bool: 'ביטים',
  struct: 'מבני נתונים',
  break: 'שטח שעוד לא מופה',
};

export const TRANSITION_LABELS: Readonly<Record<TransitionStyle, string>> = {
  jumper: 'קפיצה בין קבוצות',
  digger: 'העמקה בתוך קבוצה',
  mixed: 'גם קפיצה וגם העמקה',
  single: 'צעד אחד',
};

export const PACE_LABELS: Readonly<Record<PaceKind, string>> = {
  quick: 'נחת מהר',
  steady: 'בקצב שלו',
  struggle: 'במאבק',
};

export const PROFILE_TEXTS = {
  title: 'הפרופיל שלך',
  metricsTitle: 'המדדים',
  breadth: 'רוחב',
  breadthOf: (n: number) => `${n} מתוך 3 קבוצות`,
  ideas: 'כלים ורעיונות',
  toolsOf: (n: number) => (n === 1 ? 'כלי אחד' : `${n} כלים`),
  ideasOf: (n: number) => (n === 1 ? 'רעיון אחד' : `${n} רעיונות`),
  ideasAria: (tools: number, ideas: number) => `${tools} כלים שונים, ${ideas} רעיונות שונים`,
  levelPath: 'מסלול הרמות',
  unsolved: 'לא נפתרה',
  byWords: '✍️ פתרון במילים',
  byAi: '🤖 עבודה עם AI',
  wordsNote: 'פתרון במילים נספר ברוחב, אבל לא ברמה ובעצמאות.',
  aiNote: 'דרך בעבודה עם AI נספרת ברוחב, אבל לא ברמה ובעצמאות.',
  explanationsTitle: 'רעיונות שלא הגיעו לקוד',
  explanationsSub: 'החשיבה הייתה שם. התחביר עוד לא. הנה מה שכתבת, מילה במילה:',
  independence: 'עצמאות',
  independenceOf: (alone: number, total: number) => `${alone} מתוך ${total} נמצאו בלי רמז`,
  alone: 'לבד',
  aided: 'אחרי רמז',
  pace: 'קצב',
  persistence: 'התמדה',
  attempts: 'ניסיונות',
  similar: 'דומה מדי',
  rejected: 'נפסלו',
  hints: 'רמזים',
  transitions: 'סגנון מעבר',
  originality: 'מקוריות',
  originalityLater: 'יחושב בשלב 4, כשיהיו לנו עוד משתתפים להשוות אליהם.',
  badgesTitle: 'תגים',
  solutionsTitle: 'הדרכים שלך',
  noSolutions: 'עוד אין כאן פתרונות. הם יחכו לך בפעם הבאה.',
  galleryTitle: 'הדרכים שלא חשבת עליהן',
  gallerySub: 'עוד רעיונות שאפשר היה להחליף בהם בין 5 ל-7. לחצו על דוגמה כדי לראות למה היא עובדת.',
  galleryEmpty: 'עברת בכל המשפחות שאנחנו מכירים. אין לנו מה להוסיף!',
  way: (n: number) => `דרך ${n}`,
  equivalentTo: (n: number) => `🎁 שקול לדרך ${n}`,
  stringNote: 'מחרוזת',
  secondary: (family: string) => `גם: ${family}`,
  restart: 'שוב מההתחלה',
} as const;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

function pathSentence(p: Profile): string | null {
  const path = p.transitions.groupPath;
  if (p.solutions.length < 2) return null;
  if (path.length === 1) {
    return `כל הפתרונות שלך באו מאותו עולם, ${GROUP_WORLD[path[0]]}, ובכל פעם מזווית אחרת.`;
  }
  const first = path[0];
  const last = path[path.length - 1];
  const middle = path.slice(1, -1).map((g) => `ב${GROUP_WORLD[g]}`);
  const via = middle.length > 0 ? `, עברת ${middle.join(' וב')}` : '';
  const end = last === first ? `וחזרת ל${GROUP_WORLD[last]}` : `והגעת ל${GROUP_WORLD[last]}`;
  const head = `התחלת ב${GROUP_WORLD[first]}${via} ${end}`;
  switch (p.transitions.style) {
    case 'jumper':
      return `${head}. קפצת בין עולמות בקלילות, כמו מי שפותח כל דלת במסדרון.`;
    case 'digger':
      return `${head}, אבל רק אחרי שחפרת עמוק בכל כיוון.`;
    default:
      return `${head}. לפעמים קפצת, ולפעמים נשארת לחפור.`;
  }
}

const COUNT_WORDS = ['', 'אחד', 'שני', 'שלושה', 'ארבעה'];

function transferSentence(p: Profile): string | null {
  const t = p.ideaTransfers[0];
  if (!t) return null;
  const idea = ideaOf(t.families[0]);
  const tools = t.families.map((f) => getFamily(f).name).join(', ');
  return `לקחת רעיון אחד, ${idea.phrase}, והלבשת אותו על ${COUNT_WORDS[t.families.length]} כלים שונים (${tools}). זו הכללה במיטבה.`;
}

function wordsSentence(p: Profile): string | null {
  const parts: string[] = [];
  if (p.wordsCount > 0) {
    const how = p.wordsCount === 1 ? 'רעיון אחד שלך הגיע' : `${p.wordsCount} רעיונות שלך הגיעו`;
    const skeleton = p.solutions.some((s) => s.wordsMode === 'skeleton');
    const detail = skeleton ? ' (את המספרים השלמת בעצמך בשלד)' : '';
    parts.push(
      `${how} במילים ולא בקוד${detail}. הרעיון שלך, התחביר שלנו, ולכן הוא נספר ברוחב אבל לא ברמה ובעצמאות.`,
    );
  }
  if (p.wordsWrongParams > 0) {
    parts.push('בהסבר במילים הכיוון היה נכון והמספרים עוד לא. זה בדיוק ההבדל בין רעיון לביצוע, והחצי הקשה כבר אצלך.');
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

/** החלטה 50: בשקיפות ובכבוד — עבודה עם AI היא סגנון, לא רמאות. */
function aiSentence(p: Profile): string | null {
  const n = p.ai.solutions;
  if (n === 0) return null;
  const total = p.solutions.length;
  const how = n === total
    ? (n === 1 ? 'הדרך שלך הגיעה' : `כל ${n} הדרכים שלך הגיעו`)
    : n === 1 ? `אחת מ-${total} הדרכים הגיעה` : `${n} מ-${total} הדרכים הגיעו`;
  return `${how} בעבודה משותפת עם AI — וזה סגנון בפני עצמו. לכן ${n === 1 ? 'היא נספרת' : 'הן נספרות'} ברוחב, ולא ברמה ובעצמאות.`;
}

function levelSentence(p: Profile): string | null {
  const solved = p.solutions.filter((s) => !s.viaWords && !s.aiDeclared).map((s) => s.level);
  if (solved.length === 0 || !p.peakLevel) return null;
  const peak = getLevel(p.peakLevel);
  const start = getLevel(solved[0]);
  if (solved.length === 1) return `הפתרון שלך ברמה ${peak.emoji} ${peak.name}.`;
  if (peak.rank > start.rank) return `פתחת ברמה ${start.emoji} ${start.name}, והגעת עד ${peak.emoji} ${peak.name}.`;
  return `שמרת על רמה ${peak.emoji} ${peak.name} כבר מהפתרון הראשון.`;
}

function independenceSentence(p: Profile): string | null {
  const { alone, total, creativeAlone } = p.independence;
  if (total === 0) return null;
  if (creativeAlone === 1) return 'את הפתרון היצירתי מצאת לבד, בלי רמז.';
  if (creativeAlone > 1) return `${creativeAlone} פתרונות יצירתיים מצאת לבד, בלי רמז.`;
  if (alone === total) return total === 1 ? 'מצאת אותו לבד, בלי רמז.' : 'כל הפתרונות שלך נמצאו בלי אף רמז.';
  const aided = p.solutions.filter((s) => s.aided && !s.viaWords && !s.aiDeclared);
  if (aided.some((s) => s.followedHint)) return 'רמז פתח לך כיוון, ומשם המשכת בכוחות עצמך.';
  return 'ביקשת רמז, ובסוף הלכת לכיוון אחר לגמרי, משלך.';
}

function persistenceSentence(p: Profile): string | null {
  const { similar, gaveUp } = p.persistence;
  const parts: string[] = [];
  if (similar === 1) parts.push('פעם אחת חזרת לשביל מוכר, ומיד הלכת לחפש שביל חדש.');
  if (similar > 1) parts.push(`${similar} פעמים מצאת את עצמך בשביל שכבר הלכת בו, ובכל פעם חזרת לחפש שביל חדש.`);
  if (gaveUp) {
    if (gaveUp.afterSolutions === 0) {
      parts.push('עצרת לפני הפתרון הראשון, וזה בסדר גמור. לפעמים הדרך הראשונה היא הקשה מכולן.');
    } else {
      const solved = plural(gaveUp.afterSolutions, 'פתרון אחד', 'פתרונות');
      const tries = gaveUp.attemptsInSlot >= 2 ? ` (אחרי ${gaveUp.attemptsInSlot} ניסיונות בדרך ${gaveUp.slot + 1})` : '';
      parts.push(`עצרת אחרי ${solved}${tries}. גם לדעת מתי לעצור זו החלטה.`);
    }
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

function paceSentence(p: Profile): string | null {
  const quick = p.solutions.filter((s) => s.pace === 'quick');
  const struggle = p.solutions.filter((s) => s.pace === 'struggle');
  if (quick.length > 0 && struggle.length > 0) {
    const hardest = struggle.reduce((a, b) => (b.msFromSlotStart > a.msFromSlotStart ? b : a));
    return `${PROFILE_TEXTS.way(quick[0].slot + 1)} נחתה אצלך כמעט מיד, ואת ${PROFILE_TEXTS.way(hardest.slot + 1)} השגת במאבק אמיתי.`;
  }
  if (quick.length >= 2 && quick.length === p.solutions.length) return 'הפתרונות נחתו אצלך מהר, אחד אחרי השני.';
  if (struggle.length >= 2 && struggle.length === p.solutions.length) return 'אף פתרון לא בא בקלות, ובכל זאת כולם הגיעו.';
  return null;
}

/** התיאור: כמה משפטים שנבנים מהמסלול, ולא רק מהארכיטיפ (החלטה 34). */
export function describeProfile(p: Profile): string[] {
  return [
    ARCHETYPES[p.archetype].tagline,
    pathSentence(p),
    transferSentence(p),
    levelSentence(p),
    wordsSentence(p),
    aiSentence(p),
    independenceSentence(p),
    paceSentence(p),
    persistenceSentence(p),
  ].filter((s): s is string => s !== null);
}
