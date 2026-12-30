import { Component, computed, input, output } from '@angular/core';
import type { Cell } from '../../ai';
import { Board, CellPosition } from '../../tic-tac-toe/board';

interface DisplayRow {
  row: number;
  cells: Cell[];
}

@Component({
  imports: [],
  selector: 'app-game-board',
  styleUrl: './game-board.component.css',
  templateUrl: './game-board.component.html',
})
export class GameBoard {
  readonly board = input.required<Board>();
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

  protected cellLabel(row: number, col: number, cell: Cell): string {
    const content = cell === 1 ? 'X' : cell === -1 ? 'O' : 'empty';
    return `Row ${row + 1}, column ${col + 1}: ${content}`;
  }

  protected onCellClick(row: number, col: number, cell: Cell): void {
    if (this.isClickable(cell)) {
      this.cellClicked.emit({ row, col });
    }
  }
}
