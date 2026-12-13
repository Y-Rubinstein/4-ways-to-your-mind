// מריץ קוד ב-Web Worker עם מגבלת זמן (PLAN שלב 1). לא נבדק ב-jsdom (אין Worker).
import { failedResult, type Executor, type RunResult } from './execute';
import type { WorkerRequest } from './worker';

export const TIME_LIMIT_MS = 1000;

let worker: Worker | null = null;
let nextId = 0;
/** הרצות נכנסות לתור, כך שמגבלת הזמן נמדדת לכל הרצה בנפרד. */
let queue: Promise<unknown> = Promise.resolve();

function getWorker(): Worker {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

function discardWorker(): void {
  worker?.terminate();
  worker = null;
}

function runOnce(code: string, inputs: number[]): Promise<RunResult> {
  return new Promise((resolve) => {
    const current = getWorker();
    const id = ++nextId;

    const finish = (result: RunResult) => {
      clearTimeout(timer);
      current.removeEventListener('message', onMessage);
      current.removeEventListener('error', onError);
      resolve(result);
    };
    const onMessage = (event: MessageEvent<{ id: number; result: RunResult }>) => {
      if (event.data.id === id) finish(event.data.result);
    };
    const onError = () => {
      discardWorker();
      finish(failedResult(inputs, 'init'));
    };
    const timer = setTimeout(() => {
      // לולאה אינסופית: אי אפשר לעצור את ה-Worker מבפנים, אז מחליפים אותו בחדש
      discardWorker();
      finish(failedResult(inputs, 'timeout'));
    }, TIME_LIMIT_MS);

    current.addEventListener('message', onMessage);
    current.addEventListener('error', onError);
    const request: WorkerRequest = { id, code, inputs };
    current.postMessage(request);
  });
}

export const workerExecutor: Executor = (code, inputs) => {
  const result = queue.then(() => runOnce(code, inputs));
  queue = result.catch(() => undefined);
  return result;
};
