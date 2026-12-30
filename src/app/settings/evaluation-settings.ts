import { validateNearBestTolerance } from './near-best-tolerance';

/** Games against the random player for each side, so 1,000 games in total. */
export const EVALUATION_RANDOM_GAMES_PER_SIDE = 500;

/** How Evaluate tests the AI. Evaluation never explores. */
export interface EvaluationSettings {
  /** Self-play games, alternating the starter. */
  selfPlayGames: number;
  /** Near-best tolerance used only by Evaluate. 0 always picks the best move. */
  nearBestTolerance: number;
}

export const DEFAULT_EVALUATION_SETTINGS: EvaluationSettings = {
  selfPlayGames: 200,
  nearBestTolerance: 0,
};

/** A message describing invalid evaluation settings, or undefined if they are valid. */
export function validateEvaluationSettings(settings: EvaluationSettings): string | undefined {
  const games = settings.selfPlayGames;
  if (!Number.isSafeInteger(games) || games < 2) {
    return 'Self-play games must be a whole number of at least 2 so both sides can start.';
  }
  if (!Number.isSafeInteger(games + 2 * EVALUATION_RANDOM_GAMES_PER_SIDE)) {
    return 'The total number of evaluation games is too large.';
  }
  return validateNearBestTolerance(settings.nearBestTolerance, 'Evaluation tolerance');
}
