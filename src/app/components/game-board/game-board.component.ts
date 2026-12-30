import { Component, computed, input, output } from '@angular/core';
import type { Cell } from '../../ai';
import { Board, CellPosition, cellPositionToAction } from '../../tic-tac-toe/board';

interface DisplayRow {
  row: number;
  cells: Cell[];
}

type PredictedOutcome = 'win' | 'loss' | 'draw';

interface CellPrediction {
  text: string;
  outcome: PredictedOutcome;
}

/** Scores closer to +1 than to 0 count as a predicted win, closer to -1 as a predicted loss. */
const OUTCOME_THRESHOLD = 0.5;

@Component({
  imports: [],
  selector: 'app-game-board',
  styleUrl: './game-board.component.css',
  templateUrl: './game-board.component.html',
})
export class GameBoard {
  readonly board = input.required<Board>();
  readonly movePredictions = input<ReadonlyMap<number, number>>();
  /** True while a human may click a free cell. */
  readonly interactive = input(false);
  readonly cellClicked = output<CellPosition>();

  // Row 0 is shown at the bottom.
  protected readonly displayRows = computed<DisplayRow[]>(() =>
    this.board()
      .map((cells, row) => ({ row, cells }))
      .reverse(),
  );

  protected isClickable(cell: Cell): boolean {
    return this.interactive() && cell === 0;
  }

  protected cellPrediction(row: number, col: number): CellPrediction | undefined {
    const score = this.movePredictions()?.get(cellPositionToAction({ row, col }));
    if (score === undefined) {
      return undefined;
    }
    return { text: score.toFixed(2), outcome: predictedOutcome(score) };
  }

  protected cellLabel(
    row: number,
    col: number,
    cell: Cell,
    prediction: CellPrediction | undefined,
  ): string {
    const content = cell === 1 ? 'X' : cell === -1 ? 'O' : 'empty';
    const position = `Row ${row + 1}, column ${col + 1}: ${content}`;
    if (prediction === undefined) {
      return position;
    }
    return `${position}, AI predicts ${prediction.outcome} (${prediction.text})`;
  }

  protected onCellClick(row: number, col: number, cell: Cell): void {
    if (this.isClickable(cell)) {
      this.cellClicked.emit({ row, col });
    }
  }
}

function predictedOutcome(score: number): PredictedOutcome {
  if (score >= OUTCOME_THRESHOLD) {
    return 'win';
  }
  if (score <= -OUTCOME_THRESHOLD) {
    return 'loss';
  }
  return 'draw';
}
