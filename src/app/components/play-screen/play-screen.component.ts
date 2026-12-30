import { Component, computed, inject } from '@angular/core';
import type { Mark } from '../../ai';
import { GameMasterService } from '../../services/play/game-master.service';
import { AiStatusStoreService } from '../../services/store/ai-status-store.service';
import {
  PlayStoreService,
  type Participant,
  type PlayerKind,
} from '../../services/store/play-store.service';
import { CellPosition, cellPositionToAction } from '../../tic-tac-toe/board';
import { stateToBoard } from '../../tic-tac-toe/game';
import { GameBoard } from '../game-board/game-board.component';
import { Scoreboard } from '../scoreboard/scoreboard.component';

interface PlayerOption {
  kind: PlayerKind;
  label: string;
}

const PLAYER_OPTIONS: readonly PlayerOption[] = [
  { kind: 'human', label: 'Human' },
  { kind: 'random', label: 'Random' },
  { kind: 'ai', label: 'AI' },
];

const PARTICIPANTS: readonly Participant[] = [1, 2];

// Range of the move delay slider for computer vs. computer matches.
const MAX_MOVE_DELAY_MS = 2000;
const MOVE_DELAY_STEP_MS = 100;

// This screen is tic-tac-toe specific, so it knows the mark symbols.
const MARK_SYMBOLS: Record<Mark, string> = { 1: 'X', [-1]: 'O' };

/**
 * Tic-tac-toe Play screen: choose the players, then play or watch a match.
 * Player 1 always plays X and Player 2 always plays O; they take turns starting.
 */
@Component({
  imports: [GameBoard, Scoreboard],
  selector: 'app-play-screen',
  styleUrl: './play-screen.component.css',
  templateUrl: './play-screen.component.html',
})
export class PlayScreen {
  protected readonly gameMasterService = inject(GameMasterService);
  protected readonly playStore = inject(PlayStoreService);
  private readonly statusStore = inject(AiStatusStoreService);

  protected readonly playerOptions = PLAYER_OPTIONS;
  protected readonly participants = PARTICIPANTS;
  protected readonly maxMoveDelayMs = MAX_MOVE_DELAY_MS;
  protected readonly moveDelayStepMs = MOVE_DELAY_STEP_MS;

  /** For example "0.6 s". */
  protected readonly moveDelayLabel = computed(
    () => `${(this.playStore.computerVsComputerDelayMs() / 1000).toFixed(1)} s`,
  );

  // This screen is tic-tac-toe specific, so it knows the shape of the game state.
  protected readonly board = computed(() => stateToBoard(this.playStore.state()));
  protected readonly movePredictions = computed(() => this.gameMasterService.movePredictions());

  protected readonly statusText = computed(() => {
    switch (this.playStore.status()) {
      case 'idle':
        return this.idleText();
      case 'playing':
        return this.turnText();
      case 'finished':
        return this.resultText();
    }
  });

  protected readonly canStart = computed(() => this.gameMasterService.canStartMatch());

  /** For example "Player 2 (O)". */
  protected participantLabel(participant: Participant): string {
    return `Player ${participant} (${MARK_SYMBOLS[this.playStore.markOf(participant)]})`;
  }

  protected onPlayerChange(participant: Participant, select: HTMLSelectElement): void {
    this.gameMasterService.setPlayer(participant, select.value as PlayerKind);
  }

  protected onCellClicked(position: CellPosition): void {
    this.gameMasterService.submitHumanAction(cellPositionToAction(position));
  }

  protected onMoveDelayChange(slider: HTMLInputElement): void {
    this.gameMasterService.setComputerVsComputerDelay(slider.valueAsNumber);
  }

  private idleText(): string {
    if (this.playStore.usesAi() && this.statusStore.isBusy()) {
      return 'The AI is busy (see AI settings). Matches with the AI can start when it is done.';
    }
    if (this.gameMasterService.isAiUnavailable()) {
      return 'The near-best tolerance in AI settings is invalid. Fix it to play with the AI.';
    }
    return 'Choose the players and press Start.';
  }

  private turnText(): string {
    const mark = this.playStore.currentPlayer();
    const kind = this.playStore.playerKind(mark);
    const who = this.participantLabel(this.playStore.participantOf(mark));
    if (kind === 'human') {
      return `${who}: your turn. Click a free cell.`;
    }
    return `${who} (${kind === 'ai' ? 'AI' : 'Random'}) is thinking…`;
  }

  private resultText(): string {
    const winner = this.playStore.lastWinner();
    const result = winner === 'draw' ? 'Draw.' : `Player ${winner} wins.`;
    return `${result} Player ${this.playStore.starter()} starts the rematch.`;
  }
}
