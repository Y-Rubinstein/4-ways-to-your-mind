// סביבת האתגר: המריץ, העורך והשעון. בבדיקות מזריקים syncExecutor ו-textarea במקום Worker ו-CodeMirror.
import { createContext, useContext, type ComponentType } from 'react';
import type { Executor } from '../engine/execute';
import { workerExecutor } from '../engine/runner';
import type { EditChange } from '../challenge/integrity';
import { CodeEditor } from './CodeEditor';

export interface EditorProps {
  readonly value: string;
  /** נקרא בכל שינוי של המשתמש, עם רשימת הקטעים שנכנסו ונמחקו. */
  readonly onEdit: (next: string, changes: readonly EditChange[]) => void;
  /** Ctrl/Cmd+Enter. */
  readonly onSubmit?: () => void;
  readonly label: string;
  /** כשהמספר עולה (וגדול מ-0) העורך מקבל פוקוס — גם כשהוא נטען (סקירה, ממצא 9). */
  readonly focusToken?: number;
}

export interface ChallengeEnv {
  readonly executor: Executor;
  readonly Editor: ComponentType<EditorProps>;
  readonly now: () => number;
}

export const defaultEnv: ChallengeEnv = {
  executor: workerExecutor,
  Editor: CodeEditor,
  now: () => Date.now(),
};

const EnvContext = createContext<ChallengeEnv>(defaultEnv);

export const EnvProvider = EnvContext.Provider;

export function useEnv(): ChallengeEnv {
  return useContext(EnvContext);
}
