/** How the AI settings screen trains the AI by self-play. */
export interface TrainingSettings {
  /** Each session plays `gamesPerSession` self-play games, then trains once. */
  sessions: number;
  gamesPerSession: number;
  /** Chance per self-play move of a random legal move. Never used in the Play screen. */
  explorationRate: number;
  /** Step size of the weight updates in this run. */
  learningRate: number;
}

/** Largest learning rate the screen accepts; far above any useful value for Adam. */
export const MAX_LEARNING_RATE = 1;

/** Number of Web Workers that play the self-play games of a session at the same time. */
export const SELF_PLAY_WORKER_COUNT = 8;

export type TrainingPresetId = 'quick' | 'longer';

export interface TrainingPreset {
  id: TrainingPresetId;
  label: string;
  sessions: number;
  gamesPerSession: number;
}

// Headless runs (at 20 games per session) often reached 100% self-play draws (exploration off)
// after 2,000 games, but not reliably; 10,000 games gave the strongest measured results.
export const TRAINING_PRESETS: readonly TrainingPreset[] = [
  { id: 'quick', label: 'Quick', sessions: 100, gamesPerSession: 20 },
  { id: 'longer', label: 'Longer', sessions: 500, gamesPerSession: 20 },
];

/** One phase of the suggested training plan (development.md, "Suggested training plan"). */
export interface TrainingPlanPhase extends TrainingSettings {
  name: string;
  /** The near-best tolerance to train with; training and Play share this setting. */
  nearBestTolerance: number;
}

/**
 * Suggested, not yet measured: train with a higher tolerance than Play uses, keep exploration
 * up, and lower the learning rate only at the end. Phase 1 gives the screen's defaults.
 */
export const TRAINING_PLAN: readonly TrainingPlanPhase[] = [
  {
    name: 'Broad',
    sessions: 500,
    gamesPerSession: 20,
    explorationRate: 0.2,
    nearBestTolerance: 0.3,
    learningRate: 0.001,
  },
  {
    name: 'Settle',
    sessions: 100,
    gamesPerSession: 20,
    explorationRate: 0.15,
    nearBestTolerance: 0.3,
    learningRate: 0.0003,
  },
];

/** The near-best tolerance the plan suggests for Play and for checking with Evaluate. */
export const TRAINING_PLAN_PLAY_TOLERANCE = 0.2;

/** The first phase of the training plan. */
export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  sessions: TRAINING_PLAN[0].sessions,
  gamesPerSession: TRAINING_PLAN[0].gamesPerSession,
  explorationRate: TRAINING_PLAN[0].explorationRate,
  learningRate: TRAINING_PLAN[0].learningRate,
};

/** The near-best tolerance of the training plan's first phase. */
export const DEFAULT_MOVE_CHOICE_TOLERANCE = TRAINING_PLAN[0].nearBestTolerance;

export function totalGames(settings: TrainingSettings): number {
  return settings.sessions * settings.gamesPerSession;
}

/** The preset matching the settings' counts, or undefined for custom counts. */
export function findPresetId(settings: TrainingSettings): TrainingPresetId | undefined {
  return TRAINING_PRESETS.find(
    (preset) =>
      preset.sessions === settings.sessions && preset.gamesPerSession === settings.gamesPerSession,
  )?.id;
}

/** A message describing invalid training settings, or undefined if they are valid. */
export function validateTrainingSettings(settings: TrainingSettings): string | undefined {
  if (!isPositiveSafeInteger(settings.sessions)) {
    return 'Training sessions must be a whole number of at least 1.';
  }
  if (!isPositiveSafeInteger(settings.gamesPerSession)) {
    return 'Games per session must be a whole number of at least 1.';
  }
  if (!Number.isSafeInteger(totalGames(settings))) {
    return 'The total number of games is too large.';
  }
  const rate = settings.explorationRate;
  if (!(rate >= 0 && rate <= 1)) {
    return 'Exploration must be between 0% and 100%.';
  }
  const learningRate = settings.learningRate;
  if (!(learningRate > 0 && learningRate <= MAX_LEARNING_RATE)) {
    return `Learning rate must be greater than 0 and at most ${MAX_LEARNING_RATE}.`;
  }
  return undefined;
}

/**
 * A warning when the settings play too few moves to fill one training batch, or undefined.
 * A new or reset AI then doesn't train at all; an AI that remembers earlier moves still does.
 */
export function trainingSettingsWarning(
  settings: TrainingSettings,
  maxMovesPerGame: number,
  batchSize: number,
): string | undefined {
  const maxMoves = totalGames(settings) * maxMovesPerGame;
  if (maxMoves >= batchSize) {
    return undefined;
  }
  return (
    `These games have at most ${maxMoves} moves, but one training step needs ${batchSize}. ` +
    'A new or reset AI will not train with these settings.'
  );
}

function isPositiveSafeInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}
