/** Server-Sent Events: sends each log line to the browser as the run happens. */
import type { LogEntry, Run, RunEvent, Runner, Store } from '@gsk/core';
import type { Request, Response } from 'express';
import { HttpError, notFound } from './errors';

const MAX_STREAMS = 100;
const HEARTBEAT_MS = 15_000;

export function streamRun(store: Store, runner: Runner) {
  let open = 0;

  return async (req: Request, res: Response) => {
    if (open >= MAX_STREAMS) {
      throw new HttpError(503, 'BUSY', 'Too many live logs are open. Try again soon.');
    }
    const id = req.params.id as string;

    // Subscribe before reading the store, so nothing is lost in between.
    const pending: RunEvent[] = [];
    let deliver: (event: RunEvent) => void = (event) => pending.push(event);
    const { replay, unsubscribe } = runner.subscribe(id, (event) => deliver(event));

    let run: Run | null;
    try {
      run = await store.getRun(id);
      if (!run) throw notFound('Run');
    } catch (error) {
      unsubscribe();
      throw error;
    }
    if (res.destroyed) return unsubscribe();

    open += 1;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
    res.on('close', () => {
      open -= 1;
      clearInterval(heartbeat);
      unsubscribe();
    });

    let lastSeq = -1;
    const send = (event: string, data: unknown) =>
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const sendLog = (entry: LogEntry) => {
      if (entry.seq <= lastSeq) return;
      lastSeq = entry.seq;
      send('log', entry);
    };
    const finish = ({ status, summary, error }: Run) => {
      send('done', { status, summary, error });
      res.end();
    };
    const handle = (event: RunEvent) => {
      if (res.writableEnded) return;
      if (event.type === 'log') sendLog(event.entry);
      else finish(event.run);
    };

    if (run.status === 'done' || run.status === 'failed') {
      run.log.forEach(sendLog);
      finish(run);
      return;
    }
    replay.forEach(sendLog);
    pending.forEach(handle);
    deliver = handle;
  };
}
