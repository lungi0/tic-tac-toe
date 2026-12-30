/** How the AI settings screen trains the AI by self-play. */
export interface TrainingSettings {
  /** Each session plays `gamesPerSession` self-play games, then trains once. */
  sessions: number;
  gamesPerSession: number;
  /** Chance per self-play move of a random legal move. Never used in the Play screen. */
  explorationRate: number;
}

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

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  sessions: TRAINING_PRESETS[0].sessions,
  gamesPerSession: TRAINING_PRESETS[0].gamesPerSession,
  explorationRate: 0.1,
};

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
