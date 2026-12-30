import type { GameDefinition, GameState, Mark } from '../game/game-definition';
import { pickRandom, randomInt } from '../utils/random';

/** A finished or unfinished game stored as its starting player and the actions played. */
export interface ReplayGame {
  starter: Mark;
  actions: number[];
}

/** The position right after a move, paired with the player who made that move. */
export interface ReplayMove {
  afterstate: GameState;
  mover: Mark;
}

/**
 * The AI's memory of recent self-play positions. Training on randomly picked positions from many
 * games, instead of only the moves of the last game, gives the network a varied mix of examples
 * and lets each position be learned from more than once.
 *
 * When it is full, the oldest positions are replaced, so the AI learns mostly from recent games,
 * which reflect its current, stronger play.
 */
export class ReplayBuffer {
  private moves: ReplayMove[] = [];
  private nextMoveIndex = 0;
  private games: ReplayGame[] = [];
  private loggedMoveCount = 0;
  private openGame: { afterstate: GameState; log: ReplayGame } | undefined;

  constructor(
    private readonly game: GameDefinition,
    /** The maximum number of remembered positions. */
    private readonly capacity: number,
  ) {}

  get size(): number {
    return this.moves.length;
  }

  recordMove(state: GameState, action: number, afterstate: GameState): void {
    const mover = state.currentPlayer;
    // Once full, overwrite the oldest position instead of shifting the whole array.
    this.moves[this.nextMoveIndex] = { afterstate, mover };
    this.nextMoveIndex = (this.nextMoveIndex + 1) % this.capacity;

    // Keep an action log alongside the positions so checkpoints need not store whole boards.
    const previous = this.openGame;
    const log = previous && previous.afterstate === state ? previous.log : this.startGameLog(mover);
    log.actions.push(action);
    this.openGame = afterstate.outcome.finished ? undefined : { afterstate, log };
    this.loggedMoveCount++;
    this.dropFullyEvictedGames();
  }

  /** Random remembered positions, each shown in a randomly chosen equivalent orientation. */
  sample(count: number): ReplayMove[] {
    const samples: ReplayMove[] = [];
    for (let i = 0; i < count; i++) {
      // Pick any remembered position. The same one can be picked more than once.
      const remembered = pickRandom(this.moves);

      // Pick one of the game's symmetries, e.g. for tic-tac-toe "rotate 90°" or "mirror".
      // Symmetry 0 leaves the board unchanged.
      const symmetry = randomInt(this.game.symmetryCount);

      // Turn the board accordingly. A rotated or mirrored position is just as good or bad as
      // the original, so the AI learns from more variations of the same situation.
      const transformedAfterstate = this.game.transformState(remembered.afterstate, symmetry);

      // Turning the board doesn't change who made the move.
      samples.push({ afterstate: transformedAfterstate, mover: remembered.mover });
    }
    return samples;
  }

  exportGames(): ReplayGame[] {
    return this.games.map(({ starter, actions }) => ({ starter, actions: [...actions] }));
  }

  /** Rebuild in a separate buffer so a bad move cannot destroy the current history. */
  importGames(games: readonly ReplayGame[]): void {
    const rebuilt = new ReplayBuffer(this.game, this.capacity);
    for (const { starter, actions } of games) {
      rebuilt.openGame = undefined;
      let state = this.game.initialState(starter);
      for (const action of actions) {
        if (!this.game.legalActions(state).includes(action)) {
          throw new Error('The replay buffer contains an illegal move.');
        }
        const afterstate = this.game.applyAction(state, action);
        rebuilt.recordMove(state, action, afterstate);
        state = afterstate;
      }
    }
    this.moves = rebuilt.moves;
    this.nextMoveIndex = rebuilt.nextMoveIndex;
    this.games = rebuilt.games;
    this.loggedMoveCount = rebuilt.loggedMoveCount;
    this.openGame = undefined;
  }

  clear(): void {
    this.moves = [];
    this.nextMoveIndex = 0;
    this.games = [];
    this.loggedMoveCount = 0;
    this.openGame = undefined;
  }

  private startGameLog(starter: Mark): ReplayGame {
    const log: ReplayGame = { starter, actions: [] };
    this.games.push(log);
    return log;
  }

  private dropFullyEvictedGames(): void {
    // A partially evicted game's prefix is still needed to reconstruct its later positions.
    while (this.loggedMoveCount - this.games[0].actions.length >= this.capacity) {
      this.loggedMoveCount -= this.games.shift()!.actions.length;
    }
  }
}
