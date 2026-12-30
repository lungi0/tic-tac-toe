import { MAX_NEAR_BEST_TOLERANCE } from '../ai';

/** A message describing an invalid near-best tolerance, or undefined if it is valid. */
export function validateNearBestTolerance(tolerance: number, label: string): string | undefined {
  return tolerance >= 0 && tolerance <= MAX_NEAR_BEST_TOLERANCE
    ? undefined
    : `${label} must be between 0 and ${MAX_NEAR_BEST_TOLERANCE}.`;
}
