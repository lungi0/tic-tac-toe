import type { GameDefinition, GameState } from '../game/game-definition';
import type { ReplayMove } from './replay-buffer';
import type { ValueNetwork } from './value-network';

/**
 * Turns "this position, these legal actions" into network input: one row of numbers per action,
 * describing the position after that action from the view of the player making it.
 */
export function encodeAfterstates(
  game: GameDefinition,
  state: GameState,
  actions: readonly number[],
): number[][] {
  const mover = state.currentPlayer;
  return actions.map((action) => game.encode(game.applyAction(state, action), mover));
}

/**
 * Builds the training data: for each sampled position, the network input and the score the
 * network should learn to predict for it (the "target"), from the view of the player who moved:
 *
 * - The game is over: +1 for a win, 0 for a draw, -1 for a loss. These are the only facts the
 *   AI is ever told; everything else it works out itself.
 * - The game goes on: the opponent will pick their best reply. The target network scores every
 *   reply from the opponent's view; a reply that is good for the opponent is equally bad for us,
 *   so the target is -futureValueDiscount × (the opponent's best reply score).
 *
 * Example with a discount of 0.95: if the opponent's best reply scores +1 (they win), this
 * position's target is -0.95. Multiplying at every step back from the end makes a quick win
 * score higher than a slow one, so the AI prefers to win fast and lose late.
 */
export function makeTrainingExamples(
  game: GameDefinition,
  samples: readonly ReplayMove[],
  targetNetwork: Pick<ValueNetwork, 'predict'>,
  /** See AiPlayerConfig.futureValueDiscount. */
  futureValueDiscount: number,
): { inputs: number[][]; targets: number[][] } {
  const inputs: number[][] = [];
  const targets: number[][] = [];
  const replyInputs: number[][] = [];
  const replyGroups: { sampleIndex: number; start: number; end: number }[] = [];

  for (const [sampleIndex, { afterstate, mover }] of samples.entries()) {
    inputs.push(game.encode(afterstate, mover));
    const outcome = afterstate.outcome;
    if (outcome.finished) {
      const { winner } = outcome;
      const reward = winner === undefined ? 0 : winner === mover ? 1 : -1;
      targets.push([reward]);
      continue;
    }

    targets.push([0]); // Replaced below once the opponent's replies have been scored.
    const start = replyInputs.length;
    replyInputs.push(...encodeAfterstates(game, afterstate, game.legalActions(afterstate)));
    replyGroups.push({ sampleIndex, start, end: replyInputs.length });
  }

  if (replyInputs.length > 0) {
    // Score replies in one batch, then take the best reply for each sampled position.
    const replyScores = targetNetwork.predict(replyInputs);
    for (const { sampleIndex, start, end } of replyGroups) {
      const bestReply = Math.max(...replyScores.slice(start, end));
      // What is good for the next player is bad for the player who just moved.
      targets[sampleIndex][0] = -futureValueDiscount * bestReply;
    }
  }

  return { inputs, targets };
}
