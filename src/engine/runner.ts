// מריץ קוד ב-Web Worker עם מגבלת זמן (PLAN שלב 1, החלטות 30, 44). לא נבדק ב-jsdom (אין Worker).
// החלטה 44: Worker חדש לכל ניתוח, שנעצר (terminate) מיד אחרי ההרצה — כך שינוי של prototype,
// טיימר שנשאר או כל מצב אחר שפתרון השאיר לא דולפים לפתרון הבא.
import { failedResult, type Executor, type RunResult } from './execute';
import type { WorkerRequest } from './worker';

export const TIME_LIMIT_MS = 1000;

function createWorker(): Worker {
  return new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
}

export const workerExecutor: Executor = (code, inputs) =>
  new Promise<RunResult>((resolve) => {
    let worker: Worker;
    try {
      worker = createWorker();
    } catch {
      resolve(failedResult(inputs, 'init'));
      return;
    }
    let done = false;
    const finish = (result: RunResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    // לולאה אינסופית: אי אפשר לעצור את ה-Worker מבפנים, אז עוצרים אותו מבחוץ
    const timer = setTimeout(() => finish(failedResult(inputs, 'timeout')), TIME_LIMIT_MS);
    worker.addEventListener('message', (event: MessageEvent<{ result: RunResult }>) => finish(event.data.result));
    worker.addEventListener('error', () => finish(failedResult(inputs, 'init')));
    worker.addEventListener('messageerror', () => finish(failedResult(inputs, 'init')));
    const request: WorkerRequest = { id: 1, code, inputs };
    worker.postMessage(request);
  });
