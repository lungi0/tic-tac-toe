import type { Mark } from '../game/game-definition';
import type { ModelWeights } from '../network/value-network';
import type { PlayedGame, SelfPlayRequest, SelfPlayResponse } from './self-play-worker-protocol';

/** The parts of a Web Worker the pool uses. */
export interface SelfPlayWorker {
  onmessage: ((event: MessageEvent<SelfPlayResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: SelfPlayRequest): void;
  terminate(): void;
}

/**
 * A fixed set of workers that play self-play games at the same time. Each call splits the games
 * among the workers and returns them in the order they were requested.
 */
export class SelfPlayWorkerPool {
  private readonly workers: SelfPlayWorker[];

  constructor(createWorker: () => SelfPlayWorker, workerCount: number) {
    this.workers = Array.from({ length: workerCount }, createWorker);
  }

  async playGames(
    weights: ModelWeights,
    starters: readonly Mark[],
    explorationRate: number,
    nearBestTolerance: number,
  ): Promise<PlayedGame[]> {
    const requests = splitEvenly(starters, this.workers.length).map((chunk, index) =>
      this.request(this.workers[index], {
        weights,
        starters: chunk,
        explorationRate,
        nearBestTolerance,
      }),
    );
    return (await Promise.all(requests)).flat();
  }

  terminate(): void {
    this.workers.forEach((worker) => worker.terminate());
  }

  private request(worker: SelfPlayWorker, request: SelfPlayRequest): Promise<PlayedGame[]> {
    return new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.type === 'games') {
          resolve(data.games);
        } else {
          reject(new Error(data.message));
        }
      };
      worker.onerror = (event) => reject(new Error(event.message || 'A worker failed.'));
      worker.postMessage(request);
    });
  }
}

/** At most `parts` consecutive chunks whose sizes differ by at most 1; never an empty chunk. */
function splitEvenly<T>(items: readonly T[], parts: number): T[][] {
  const chunks: T[][] = [];
  const baseSize = Math.floor(items.length / parts);
  const largerChunks = items.length % parts;
  let start = 0;
  for (let i = 0; i < parts; i++) {
    const size = baseSize + (i < largerChunks ? 1 : 0);
    if (size > 0) {
      chunks.push(items.slice(start, start + size));
    }
    start += size;
  }
  return chunks;
}
