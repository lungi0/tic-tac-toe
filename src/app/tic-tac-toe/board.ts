import type { Cell } from '../ai';

export const ROWS = 3;
export const COLS = 3;

/** 0 is an empty cell. */

export type Board = Cell[][];

export interface CellPosition {
  row: number;
  col: number;
}

export function actionToCellPosition(action: number): CellPosition {
  return { row: Math.floor(action / COLS), col: action % COLS };
}

export function cellPositionToAction({ row, col }: CellPosition): number {
  return row * COLS + col;
}

export function flatBoardToBoard(flatBoard: readonly Cell[]): Board {
  return Array.from({ length: ROWS }, (_, row) => flatBoard.slice(row * COLS, (row + 1) * COLS));
}
