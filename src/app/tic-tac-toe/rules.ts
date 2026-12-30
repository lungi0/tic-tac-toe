import type { Cell, Mark } from '../ai';
import { actionToCellPosition, Board, COLS, flatBoardToBoard, ROWS } from './board';

const WIN_LENGTH = 3;

// Row, column and both diagonals, each as a [rowStep, colStep] direction.
const LINE_DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** True if the mark at (row, col) completes a line for the given player. */
export function checkWinner(board: Board, row: number, col: number, player: Mark): boolean {
  return LINE_DIRECTIONS.some(
    ([rowStep, colStep]) => countLine(board, row, col, rowStep, colStep, player) >= WIN_LENGTH,
  );
}

export function checkWinnerFlatBoard(
  flatBoard: readonly Cell[],
  action: number,
  player: Mark,
): boolean {
  const { row, col } = actionToCellPosition(action);
  return checkWinner(flatBoardToBoard(flatBoard), row, col, player);
}

function countLine(
  board: Board,
  row: number,
  col: number,
  rowStep: number,
  colStep: number,
  player: Mark,
): number {
  const forward = countConsecutiveMarks(board, row, col, rowStep, colStep, player);
  const backward = countConsecutiveMarks(board, row, col, -rowStep, -colStep, player);
  // The starting cell is counted in both directions.
  return forward + backward - 1;
}

function countConsecutiveMarks(
  board: Board,
  row: number,
  col: number,
  rowStep: number,
  colStep: number,
  player: Mark,
): number {
  let count = 0;
  while (isInsideBoard(row, col) && board[row][col] === player) {
    count++;
    row += rowStep;
    col += colStep;
  }
  return count;
}

function isInsideBoard(row: number, col: number): boolean {
  return row >= 0 && row < ROWS && col >= 0 && col < COLS;
}
