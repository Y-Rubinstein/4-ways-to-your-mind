// ממפה Verdict להודעת משוב לממשק: גוון, כותרת, גוף והערות.
import { getFamily, getGroup, type FamilyId } from '../engine/families';
import { TEXTS } from '../engine/texts';
import { continuesIdea } from '../profile/ideas';
import type { AttemptVerdict } from './state';
import { UI_TEXTS } from './texts';

export type FeedbackTone = 'new' | 'wow' | 'warn' | 'bad' | 'brave' | 'quiet';

export interface FeedbackView {
  readonly tone: FeedbackTone;
  readonly title: string;
  readonly message: string;
  readonly notes: readonly string[];
}

/**
 * @param previousFamilies משפחות הפתרונות שהתקבלו לפני הפתרון הזה — כדי לזהות "אותו רעיון, כלי אחר" (החלטה 46).
 * @param aiDeclared הפתרון הוצהר כעבודה משותפת עם AI (החלטה 50).
 */
export function describeVerdict(
  verdict: AttemptVerdict,
  previousFamilies: readonly FamilyId[] = [],
  aiDeclared = false,
): FeedbackView {
  const t = UI_TEXTS.titles;
  switch (verdict.kind) {
    case 'accepted': {
      const family = getFamily(verdict.family);
      const group = getGroup(family.group);
      const notes: string[] = [];
      if (continuesIdea(verdict.family, previousFamilies)) notes.push(UI_TEXTS.sameIdea);
      if (verdict.equivalentTo !== null) notes.push(UI_TEXTS.equivalent(verdict.equivalentTo + 1));
      if (verdict.stringNote) notes.push(UI_TEXTS.stringNote);
      if (aiDeclared) notes.push(UI_TEXTS.aiDeclaredNote);
      if (family.isBreakthrough) return { tone: 'wow', title: TEXTS.breakthrough, message: '', notes };
      const message = verdict.isNewGroup
        ? UI_TEXTS.newGroup(group.name)
        : UI_TEXTS.sameGroup(group.name, family.name);
      return { tone: 'new', title: TEXTS.accepted, message, notes };
    }
    case 'similar':
      return { tone: 'warn', title: t.similar, message: verdict.message, notes: [] };
    case 'broken':
      return { tone: 'bad', title: t.broken, message: verdict.message, notes: [] };
    case 'syntax':
      return { tone: 'bad', title: t.syntax, message: verdict.message, notes: [] };
    case 'unsafe':
      return { tone: 'bad', title: t.unsafe, message: verdict.message, notes: [] };
    case 'banned':
      return { tone: 'bad', title: t.banned, message: verdict.message, notes: [] };
    case 'disguised':
      return { tone: 'brave', title: t.disguised, message: verdict.message, notes: [] };
    case 'withdrawn':
      return { tone: 'quiet', title: UI_TEXTS.withdrawnTitle, message: verdict.message, notes: [] };
  }
}

/** המשוב כמשפט אחד — לאזור ההכרזות של קורא המסך. */
export function feedbackText(view: FeedbackView): string {
  return [view.title, view.message, ...view.notes].filter((s) => s !== '').join(' ');
}
