// סביבת האתגר: המנוע, המריץ, העורך, השעון, הנראות והאחסון.
// בבדיקות מזריקים syncExecutor, textarea, שעון מדומה, נראות מדומה ואחסון בזיכרון, ולפעמים מנוע שנכשל (החלטה 80).
import { createContext, useContext, useEffect, useRef, useState, type ComponentType } from 'react';
import type { analyze } from '../engine/analyze';
import type { Executor } from '../engine/execute';
import { workerExecutor } from '../engine/runner';
import type { EditChange } from '../challenge/integrity';
import { createActiveClock, type ActiveClock } from '../challenge/activeClock';
import { browserStore, type KeyValueStore } from '../challenge/progress';
import { preloadedLazy } from './preloadedLazy';

// CodeMirror כבד, ולכן נטען בנפרד מהבאנדל הראשי. ה-Slot עוטף את העורך ב-Suspense.
const CodeEditor = preloadedLazy(() => import('./CodeEditor').then((m) => m.CodeEditor));

export interface EditorProps {
  readonly value: string;
  /** נקרא בכל שינוי של המשתמש, עם רשימת הקטעים שנכנסו ונמחקו. */
  readonly onEdit: (next: string, changes: readonly EditChange[]) => void;
  /** Ctrl/Cmd+Enter. */
  readonly onSubmit?: () => void;
  readonly label: string;
  /** כשהמספר עולה (וגדול מ-0) העורך מקבל פוקוס — גם כשהוא נטען (specs/stage-2/review.md, ממצא 9). */
  readonly focusToken?: number;
}

/** האם הכרטיסייה גלויה, והודעה כשזה משתנה (החלטה 76). */
export interface Visibility {
  visible(): boolean;
  /** מחזיר פונקציה שמבטלת את ההרשמה. */
  subscribe(onChange: () => void): () => void;
  /** הדף נסגר או מוחלף (pagehide). אופציונלי. */
  subscribeLeave?(onLeave: () => void): () => void;
}

export interface ChallengeEnv {
  /**
   * המנוע. בלי — analyze האמיתי, שנטען עם מסך האתגר ולא בבאנדל הראשי.
   * בבדיקות מזריקים מנוע שזורק, כדי לבדוק תקלה פנימית (החלטה 80).
   */
  readonly analyze?: typeof analyze;
  readonly executor: Executor;
  readonly Editor: ComponentType<EditorProps>;
  /** שעון קיר. */
  readonly now: () => number;
  readonly visibility: Visibility;
  /** האחסון המקומי של ההתקדמות (החלטה 78). */
  readonly storage: KeyValueStore;
}

/** document.visibilityState ו-visibilitychange. בלי document — תמיד גלוי. */
export const documentVisibility: Visibility = {
  visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  subscribe(onChange) {
    if (typeof document === 'undefined') return () => {};
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  },
  subscribeLeave(onLeave) {
    if (typeof window === 'undefined') return () => {};
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  },
};

export const defaultEnv: ChallengeEnv = {
  executor: workerExecutor,
  Editor: CodeEditor,
  now: () => Date.now(),
  visibility: documentVisibility,
  storage: browserStore,
};

const EnvContext = createContext<ChallengeEnv>(defaultEnv);

export const EnvProvider = EnvContext.Provider;

export function useEnv(): ChallengeEnv {
  return useContext(EnvContext);
}

export interface ActiveClockEvents {
  /** הכרטיסייה חזרה להיות גלויה אחרי `hiddenMs` (שעון קיר) ברקע. */
  readonly onReturn?: (hiddenMs: number) => void;
  /** הכרטיסייה הוסתרה, או שהדף נסגר. רגע טוב לשמור. */
  readonly onLeave?: () => void;
}

/**
 * שעון פעיל שמחובר לנראות של ה-env (החלטה 76).
 * @param activeAtStart זמן פעיל שכבר נצבר (בהמשך אתגר שמור). נקרא רק ביצירה.
 */
export function useActiveClock(activeAtStart = 0, events: ActiveClockEvents = {}): ActiveClock {
  const { now, visibility } = useEnv();
  const [clock] = useState(() => createActiveClock(now, visibility.visible(), activeAtStart));
  const eventsRef = useRef(events);
  eventsRef.current = events;

  useEffect(() => {
    const onChange = () => {
      const visible = visibility.visible();
      const hiddenMs = clock.setVisible(visible);
      if (hiddenMs !== null) eventsRef.current.onReturn?.(hiddenMs);
      if (!visible) eventsRef.current.onLeave?.();
    };
    const offChange = visibility.subscribe(onChange);
    const offLeave = visibility.subscribeLeave?.(() => eventsRef.current.onLeave?.()) ?? (() => {});
    // אם הנראות השתנתה בין היצירה להרשמה.
    onChange();
    return () => {
      offChange();
      offLeave();
    };
  }, [clock, visibility]);

  return clock;
}
