import { computed, inject, Service, signal } from '@angular/core';
import type { GameState, Mark } from '../../ai';
import { GAME_DEFINITION } from '../../game/game-token';

export type PlayerKind = 'human' | 'random' | 'ai';

/** Player 1 (always mark 1) or Player 2 (always mark -1). They take turns starting. */
export type Participant = 1 | 2;

export type MatchWinner = Participant | 'draw';

/** idle: no match started; playing: waiting for a move; finished: result shown until the next match. */
export type MatchStatus = 'idle' | 'playing' | 'finished';

/** Wins per participant (not per mark) and draws. */
export interface Score {
  p1: number;
  p2: number;
  draw: number;
}

const EMPTY_SCORE: Score = { p1: 0, p2: 0, draw: 0 };

/** Pause before each computer move, so people can follow the game. */
export const COMPUTER_MOVE_DELAY_MS = 600;

/**
 * Data store for the Play screen: who plays, the board, and the score. Kept here so the score
 * survives screen switches. Only GameMasterService reports changes; the Play screen reads it.
 */
@Service()
export class PlayStoreService {
  private readonly game = inject(GAME_DEFINITION);

  private readonly player1Kind = signal<PlayerKind>('human');
  private readonly player2Kind = signal<PlayerKind>('ai');
  private readonly starterValue = signal<Participant>(1);
  private readonly lastWinnerValue = signal<MatchWinner | undefined>(undefined);
  private readonly gameState = signal(this.game.initialState(1));
  private readonly matchStatus = signal<MatchStatus>('idle');
  private readonly scoreValue = signal<Score>(EMPTY_SCORE);
  private readonly computerVsComputerDelay = signal(COMPUTER_MOVE_DELAY_MS);

  readonly player1 = this.player1Kind.asReadonly();
  readonly player2 = this.player2Kind.asReadonly();
  /** The participant who moves first in the current or next match. */
  readonly starter = this.starterValue.asReadonly();
  /** Winner of the last finished match; undefined until a match finishes. */
  readonly lastWinner = this.lastWinnerValue.asReadonly();
  readonly state = this.gameState.asReadonly();
  readonly status = this.matchStatus.asReadonly();
  readonly score = this.scoreValue.asReadonly();
  /** Pause before each move when both players are computers. Kept when the players change. */
  readonly computerVsComputerDelayMs = this.computerVsComputerDelay.asReadonly();

  readonly currentPlayer = computed(() => this.state().currentPlayer);
  readonly isHumanTurn = computed(
    () => this.status() === 'playing' && this.playerKind(this.currentPlayer()) === 'human',
  );
  readonly usesAi = computed(() => this.player1() === 'ai' || this.player2() === 'ai');
  readonly isComputerVsComputer = computed(
    () => this.player1() !== 'human' && this.player2() !== 'human',
  );

  /** The kind of player that plays the given mark. */
  playerKind(mark: Mark): PlayerKind {
    return this.participantKind(this.participantOf(mark));
  }

  participantKind(participant: Participant): PlayerKind {
    return participant === 1 ? this.player1() : this.player2();
  }

  participantOf(mark: Mark): Participant {
    return mark === 1 ? 1 : 2;
  }

  markOf(participant: Participant): Mark {
    return participant === 1 ? 1 : -1;
  }

  /** A participant changed: forgets the score and last winner, and lets Player 1 start again. */
  playerChanged(participant: Participant, kind: PlayerKind): void {
    (participant === 1 ? this.player1Kind : this.player2Kind).set(kind);
    this.scoreValue.set(EMPTY_SCORE);
    this.starterValue.set(1);
    this.lastWinnerValue.set(undefined);
    this.boardCleared();
  }

  matchStarted(): void {
    this.gameState.set(this.game.initialState(this.markOf(this.starter())));
    this.matchStatus.set('playing');
  }

  stateChanged(state: GameState): void {
    this.gameState.set(state);
  }

  /** Credits the winner and lets the other participant start the next match. */
  matchFinished(winner: MatchWinner): void {
    this.matchStatus.set('finished');
    this.lastWinnerValue.set(winner);
    this.scoreValue.update((score) => addToScore(score, winner));
    this.starterValue.update((starter) => (starter === 1 ? 2 : 1));
  }

  /** Shows an empty board with no match running. */
  boardCleared(): void {
    this.gameState.set(this.game.initialState(1));
    this.matchStatus.set('idle');
  }

  computerVsComputerDelayChanged(delayMs: number): void {
    this.computerVsComputerDelay.set(delayMs);
  }
}

function addToScore(score: Score, winner: MatchWinner): Score {
  switch (winner) {
    case 1:
      return { ...score, p1: score.p1 + 1 };
    case 2:
      return { ...score, p2: score.p2 + 1 };
    case 'draw':
      return { ...score, draw: score.draw + 1 };
  }
}
