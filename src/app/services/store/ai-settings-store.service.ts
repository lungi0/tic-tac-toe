import { computed, inject, Service, signal } from '@angular/core';
import { DEFAULT_NEAR_BEST_TOLERANCE } from '../../ai';
import { AI_PLAYER_CONFIG, GAME_DEFINITION } from '../../game/game-token';
import {
  DEFAULT_EVALUATION_SETTINGS,
  validateEvaluationSettings,
  type EvaluationSettings,
} from '../../settings/evaluation-settings';
import { validateNearBestTolerance } from '../../settings/near-best-tolerance';
import {
  DEFAULT_TRAINING_SETTINGS,
  findPresetId,
  totalGames,
  TRAINING_PRESETS,
  trainingSettingsWarning,
  validateTrainingSettings,
  type TrainingPresetId,
  type TrainingSettings,
} from '../../settings/training-settings';

/**
 * Data store for the settings chosen on the AI settings screen. Kept here so they survive
 * screen switches and are shared by the screens and the AI services.
 */
@Service()
export class AiSettingsStoreService {
  private readonly game = inject(GAME_DEFINITION);
  private readonly aiConfig = inject(AI_PLAYER_CONFIG);
  private readonly _trainingSettings = signal<TrainingSettings>(DEFAULT_TRAINING_SETTINGS);
  private readonly _evaluationSettings = signal<EvaluationSettings>(DEFAULT_EVALUATION_SETTINGS);
  private readonly _nearBestTolerance = signal(DEFAULT_NEAR_BEST_TOLERANCE);

  readonly trainingSettings = this._trainingSettings.asReadonly();
  readonly evaluationSettings = this._evaluationSettings.asReadonly();
  /**
   * The AI picks randomly among moves valued within this of its best move, in training and in
   * Play. 0 always picks the best move.
   */
  readonly nearBestTolerance = this._nearBestTolerance.asReadonly();

  readonly totalGames = computed(() => totalGames(this.trainingSettings()));
  /** The preset matching the current counts, or undefined for custom counts. */
  readonly presetId = computed(() => findPresetId(this.trainingSettings()));
  /** Messages describing invalid settings, or undefined if they are valid. */
  readonly trainingError = computed(() => validateTrainingSettings(this.trainingSettings()));
  /** Valid settings that may not train the AI. Does not block training. */
  readonly trainingWarning = computed(() =>
    trainingSettingsWarning(
      this.trainingSettings(),
      this.game.maxMovesPerGame,
      this.aiConfig.batchSize,
    ),
  );
  readonly evaluationError = computed(() => validateEvaluationSettings(this.evaluationSettings()));
  /** Blocks training and Play matches with the AI. */
  readonly nearBestToleranceError = computed(() =>
    validateNearBestTolerance(this.nearBestTolerance(), 'Near-best tolerance'),
  );

  updateTraining(changes: Partial<TrainingSettings>): void {
    this._trainingSettings.update((settings) => ({ ...settings, ...changes }));
  }

  applyPreset(id: TrainingPresetId): void {
    const preset = TRAINING_PRESETS.find((candidate) => candidate.id === id);
    if (preset) {
      this.updateTraining({ sessions: preset.sessions, gamesPerSession: preset.gamesPerSession });
    }
  }

  updateEvaluation(changes: Partial<EvaluationSettings>): void {
    this._evaluationSettings.update((settings) => ({ ...settings, ...changes }));
  }

  setNearBestTolerance(tolerance: number): void {
    this._nearBestTolerance.set(tolerance);
  }
}
