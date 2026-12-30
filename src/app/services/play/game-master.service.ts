import { inject, Service } from '@angular/core';
import { RandomPlayer, type GameResult, type Player } from '../../ai';
import { GAME_DEFINITION } from '../../game/game-token';
import { ActiveAiService } from '../ai/active-ai.service';
import { AiOperationLockService } from '../ai/ai-operation-lock.service';
import { AiSettingsStoreService } from '../store/ai-settings-store.service';
import { AiStatusStoreService } from '../store/ai-status-store.service';
import {
  COMPUTER_MOVE_DELAY_MS,
  PlayStoreService,
  type MatchWinner,
  type Participant,
  type PlayerKind,
} from '../store/play-store.service';

/**
 * Runs Play matches between humans, the random player, and the AI, and reports them to
 * PlayStoreService. Player 1 always has mark 1 and Player 2 mark -1. After every finished match,
 * the other player starts the next one. Matches never train the AI or record anything for training.
 */
@Service()
export class GameMasterService {
  private readonly game = inject(GAME_DEFINITION);
  private readonly activeAiService = inject(ActiveAiService);
  private readonly operationLockService = inject(AiOperationLockService);
  private readonly settingsStore = inject(AiSettingsStoreService);
  private readonly statusStore = inject(AiStatusStoreService);
  private readonly playStore = inject(PlayStoreService);
  private readonly randomPlayer = new RandomPlayer(this.game);
  private readonly aiPlayer: Player = {
    selectAction: (state) =>
      this.activeAiService.selectAction(state, this.settingsStore.nearBestTolerance()),
  };

  // Increased for every new or stopped match, so delayed moves of an old match are ignored.
  private matchId = 0;
  private pendingMove: ReturnType<typeof setTimeout> | undefined;
  private holdsAi = false;

  /** True if the AI is needed but busy with a model operation or has an invalid move setting. */
  isAiUnavailable(): boolean {
    return (
      this.playStore.usesAi() &&
      (this.statusStore.isBusy() || this.settingsStore.nearBestToleranceError() !== undefined)
    );
  }

  /** False while a match runs, or while the AI is needed but unavailable. */
  canStartMatch(): boolean {
    return this.playStore.status() !== 'playing' && !this.isAiUnavailable();
  }

  /** Predictions for the current board, suspended while an AI operation runs. */
  movePredictions(): ReadonlyMap<number, number> | undefined {
    return this.statusStore.isBusy()
      ? undefined
      : this.activeAiService.scoreActions(this.playStore.state());
  }

  /**
   * Changes who plays as a participant. Not allowed during a match; clears the board and the
   * score, and gives Player 1 mark 1 again.
   */
  setPlayer(participant: Participant, kind: PlayerKind): void {
    if (this.playStore.status() !== 'playing') {
      this.playStore.playerChanged(participant, kind);
    }
  }

  /** Starts a new match with the selected players. Returns false if it can't start now. */
  startMatch(): boolean {
    if (!this.canStartMatch() || !this.reserveAiIfNeeded()) {
      return false;
    }
    this.matchId++;
    this.playStore.matchStarted();
    this.continueMatch();
    return true;
  }

  /** Abandons a running match and cancels any pending computer move. */
  stopMatch(): void {
    this.cancelPendingMove();
    this.matchId++;
    if (this.playStore.status() === 'playing') {
      this.playStore.boardCleared();
    }
    this.releaseAi();
  }

  /** A move by a human player. Ignored unless it is a human's turn and the move is legal. */
  submitHumanAction(action: number): boolean {
    if (
      !this.playStore.isHumanTurn() ||
      !this.game.legalActions(this.playStore.state()).includes(action)
    ) {
      return false;
    }
    this.commitAction(action);
    return true;
  }

  /**
   * Sets the pause before each move when both players are computers. Also applies to the next
   * move of a running match. Ignored unless it is a number of at least 0.
   */
  setComputerVsComputerDelay(delayMs: number): void {
    if (Number.isFinite(delayMs) && delayMs >= 0) {
      this.playStore.computerVsComputerDelayChanged(delayMs);
    }
  }

  private continueMatch(): void {
    const outcome = this.playStore.state().outcome;
    if (outcome.finished) {
      this.finishMatch(outcome.winner);
    } else if (this.playStore.playerKind(this.playStore.currentPlayer()) !== 'human') {
      this.scheduleComputerTurn();
    }
  }

  private scheduleComputerTurn(): void {
    const matchId = this.matchId;
    this.pendingMove = setTimeout(() => this.playComputerTurn(matchId), this.computerMoveDelayMs());
  }

  private computerMoveDelayMs(): number {
    return this.playStore.isComputerVsComputer()
      ? this.playStore.computerVsComputerDelayMs()
      : COMPUTER_MOVE_DELAY_MS;
  }

  private playComputerTurn(matchId: number): void {
    this.pendingMove = undefined;
    if (matchId !== this.matchId || this.playStore.status() !== 'playing') {
      return;
    }
    const player = this.computerPlayer(this.playStore.playerKind(this.playStore.currentPlayer()));
    this.commitAction(player.selectAction(this.playStore.state()));
  }

  private computerPlayer(kind: PlayerKind): Player {
    return kind === 'ai' ? this.aiPlayer : this.randomPlayer;
  }

  private commitAction(action: number): void {
    this.playStore.stateChanged(this.game.applyAction(this.playStore.state(), action));
    this.continueMatch();
  }

  private finishMatch(winner: GameResult): void {
    const matchWinner: MatchWinner =
      winner === undefined ? 'draw' : this.playStore.participantOf(winner);
    this.playStore.matchFinished(matchWinner);
    this.releaseAi();
  }

  private reserveAiIfNeeded(): boolean {
    if (!this.playStore.usesAi()) {
      return true;
    }
    this.holdsAi = this.operationLockService.reserveForMatch();
    return this.holdsAi;
  }

  private releaseAi(): void {
    if (this.holdsAi) {
      this.holdsAi = false;
      this.operationLockService.releaseMatch();
    }
  }

  private cancelPendingMove(): void {
    clearTimeout(this.pendingMove);
    this.pendingMove = undefined;
  }
}
