import type { GameDefinition, GameState } from '../game/game-definition';
import { pickRandom } from '../utils/random';
import type { Player } from './player';

/** Plays a random legal move. Not a training source; only an opponent in Play and evaluation. */
export class RandomPlayer implements Player {
  constructor(private readonly game: GameDefinition) {}

  selectAction(state: GameState): number {
    return pickRandom(this.game.legalActions(state));
  }
}
