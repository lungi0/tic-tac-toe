export function rotateFlatBoard<T>(flatBoard: T[]): T[] {
  // prettier-ignore
  return [
    flatBoard[2], flatBoard[5], flatBoard[8],
    flatBoard[1], flatBoard[4], flatBoard[7],
    flatBoard[0], flatBoard[3], flatBoard[6],
  ];
}

export function mirrorFlatBoard<T>(flatBoard: T[]): T[] {
  // prettier-ignore
  return [
    flatBoard[2], flatBoard[1], flatBoard[0],
    flatBoard[5], flatBoard[4], flatBoard[3],
    flatBoard[8], flatBoard[7], flatBoard[6],
  ];
}

// The 8 board symmetries (4 rotations, each with and without mirror) as index permutations:
// transformed[i] = original[permutation[i]].
export const SYMMETRY_PERMUTATIONS: number[][] = createSymmetryPermutations();

function createSymmetryPermutations(): number[][] {
  const permutations: number[][] = [];
  let rotated = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = 0; i < 4; i++) {
    permutations.push(rotated, mirrorFlatBoard(rotated));
    rotated = rotateFlatBoard(rotated);
  }
  return permutations;
}
