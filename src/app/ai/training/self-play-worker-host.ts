import type { GameDefinition } from '../game/game-definition';
import { playGame } from '../game/play-game';
import * as tf from '../network/tf';
import type { AiPlayerConfig } from '../players/ai-player-config';
import { AiPlayer } from '../players/ai-player';
import type { PlayedGame, SelfPlayRequest, SelfPlayResponse } from './self-play-worker-protocol';

/** The part of a worker's global scope that the host uses. */
export interface WorkerScope {
  onmessage: ((event: MessageEvent<SelfPlayRequest>) => void) | null;
  postMessage(message: SelfPlayResponse): void;
}

/**
 * Runs inside a Web Worker: plays the self-play games the pool asks for. The worker only plays
 * with the weights it is sent; it never trains, and the pool records its games for training.
 * Call this from the worker's entry file with the game and config the main thread uses.
 */
export function hostSelfPlayWorker(
  scope: WorkerScope,
  game: GameDefinition,
  config: Partial<AiPlayerConfig>,
): void {
  // Each worker has its own tiny network; the CPU backend avoids one GPU context per worker.
  const backendReady = tf.setBackend('cpu').then(() => tf.ready());
  let aiPlayer: AiPlayer | undefined;

  scope.onmessage = async ({ data }) => {
    try {
      await backendReady;
      aiPlayer ??= new AiPlayer(game, config);
      aiPlayer.loadWeights(data.weights);
      scope.postMessage({ type: 'games', games: playGames(game, aiPlayer, data) });
    } catch (error) {
      scope.postMessage({ type: 'error', message: String(error) });
    }
  };
}

function playGames(game: GameDefinition, aiPlayer: AiPlayer, request: SelfPlayRequest) {
  const { starters, explorationRate, nearBestTolerance } = request;
  return starters.map((starter): PlayedGame => {
    const actions: number[] = [];
    const winner = playGame(
      game,
      starter,
      (state) => aiPlayer.selectAction(state, explorationRate, nearBestTolerance),
      (_state, action) => actions.push(action),
    );
    return { starter, actions, winner };
  });
}
