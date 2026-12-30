import type { GameState } from '../game/game-definition';

/** Anything that can pick an action for the player to move: the AI, a random player, etc. */
export interface Player {
  selectAction(state: GameState): number;
}
