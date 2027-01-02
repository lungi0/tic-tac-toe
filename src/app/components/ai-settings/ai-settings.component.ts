import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MAX_NEAR_BEST_TOLERANCE,
  type EvaluationResult,
  type OpponentResults,
  type SelfPlayResults,
} from '../../ai';
import { AiEvaluationService } from '../../services/ai/ai-evaluation.service';
import { AiModelsService } from '../../services/ai/ai-models.service';
import { AiTrainingService } from '../../services/ai/ai-training.service';
import { AiSettingsStoreService } from '../../services/store/ai-settings-store.service';
import { AiStatusStoreService } from '../../services/store/ai-status-store.service';
import { EVALUATION_RANDOM_GAMES_PER_SIDE } from '../../settings/evaluation-settings';
import {
  MAX_LEARNING_RATE,
  TRAINING_PLAN,
  TRAINING_PLAN_PLAY_TOLERANCE,
  TRAINING_PRESETS,
  type TrainingPlanPhase,
  type TrainingPresetId,
} from '../../settings/training-settings';

interface TrainingPlanRow {
  name: string;
  games: string;
  exploration: string;
  nearBestTolerance: number;
  learningRate: number;
}

interface ResultRow {
  label: string;
  count: number;
  percent: string;
}

interface ResultGroup {
  title: string;
  rows: ResultRow[];
}

@Component({
  imports: [FormsModule],
  selector: 'app-ai-settings',
  styleUrl: './ai-settings.component.css',
  templateUrl: './ai-settings.component.html',
})
export class AiSettingsScreen {
  protected readonly settingsStore = inject(AiSettingsStoreService);
  protected readonly statusStore = inject(AiStatusStoreService);
  protected readonly modelsService = inject(AiModelsService);
  protected readonly trainingService = inject(AiTrainingService);
  protected readonly evaluationService = inject(AiEvaluationService);
  protected readonly presets = TRAINING_PRESETS;
  protected readonly evaluationRandomGamesPerSide = EVALUATION_RANDOM_GAMES_PER_SIDE;
  protected readonly maxNearBestTolerance = MAX_NEAR_BEST_TOLERANCE;
  protected readonly maxLearningRate = MAX_LEARNING_RATE;
  protected readonly trainingPlanRows = TRAINING_PLAN.map(toTrainingPlanRow);
  protected readonly trainingPlanPlayTolerance = TRAINING_PLAN_PLAY_TOLERANCE;

  protected readonly canTrain = computed(
    () =>
      this.statusStore.canChangeModel() &&
      !this.settingsStore.trainingError() &&
      !this.settingsStore.nearBestToleranceError(),
  );

  protected readonly canEvaluate = computed(
    () => !this.statusStore.isBusy() && !this.settingsStore.evaluationError(),
  );

  protected readonly explorationPercent = computed(() => {
    const rate = this.settingsStore.trainingSettings().explorationRate;
    return Number.isFinite(rate) ? Number((rate * 100).toPrecision(15)) : null;
  });

  protected readonly learningRateValue = computed(() => {
    const rate = this.settingsStore.trainingSettings().learningRate;
    return Number.isFinite(rate) ? rate : null;
  });

  protected readonly nearBestToleranceValue = computed(() => {
    const tolerance = this.settingsStore.nearBestTolerance();
    return Number.isFinite(tolerance) ? tolerance : null;
  });

  protected readonly evaluationToleranceValue = computed(() => {
    const tolerance = this.settingsStore.evaluationSettings().nearBestTolerance;
    return Number.isFinite(tolerance) ? tolerance : null;
  });

  protected readonly evaluationSelfPlayGamesValue = computed(() => {
    const games = this.settingsStore.evaluationSettings().selfPlayGames;
    return Number.isFinite(games) ? games : null;
  });

  protected readonly modelDescription = computed(() => {
    const games = this.statusStore.gamesTrained();
    const trained = games === 0 ? 'untrained' : `trained on ${formatNumber(games)} self-play games`;
    const unsaved = this.statusStore.isUnsaved() ? ' (not saved)' : '';
    return `Active AI: ${trained}${unsaved}.`;
  });

  protected readonly trainingResultsTitle = computed(() =>
    this.statusStore.currentOperation() === 'training'
      ? 'Results so far'
      : 'Results of the last training run',
  );

  protected readonly trainingResultRows = computed(() => {
    const results = this.statusStore.trainingResults();
    return results ? toResultRows(results) : [];
  });

  protected readonly evaluationResultGroups = computed(() => {
    const results = this.statusStore.evaluationResults();
    return results ? toEvaluationGroups(results) : [];
  });

  protected readonly evaluationSummary = computed(() => {
    const results = this.statusStore.evaluationResults();
    return results ? summarizeEvaluation(results) : '';
  });

  protected readonly operationText = computed(() => {
    const progress = this.statusStore.trainingProgress();
    const evaluationProgress = this.statusStore.evaluationProgress();
    switch (this.statusStore.currentOperation()) {
      case 'training':
        return progress
          ? `Training: session ${formatNumber(progress.sessionsDone)} of ${formatNumber(progress.sessions)} (${formatNumber(progress.gamesPlayed)} games)`
          : 'Training…';
      case 'saving':
        return 'Saving the AI…';
      case 'restoring':
        return 'Restoring the saved AI…';
      case 'loading':
        return 'Loading the saved AI…';
      case 'resetting':
        return 'Resetting the AI…';
      case 'evaluating':
        return evaluationProgress
          ? `Evaluating: ${formatNumber(evaluationProgress.gamesPlayed)} of ${formatNumber(evaluationProgress.totalGames)} games`
          : 'Evaluating…';
      case 'importing':
        return 'Importing…';
      case 'exporting':
        return 'Exporting…';
      default:
        return '';
    }
  });

  protected formatNumber = formatNumber;

  protected applyPreset(id: TrainingPresetId): void {
    this.settingsStore.applyPreset(id);
  }

  protected setSessions(input: HTMLInputElement): void {
    this.settingsStore.updateTraining({ sessions: input.valueAsNumber });
  }

  protected setGamesPerSession(input: HTMLInputElement): void {
    this.settingsStore.updateTraining({ gamesPerSession: input.valueAsNumber });
  }

  protected setExplorationPercent(percent: number | null): void {
    this.settingsStore.updateTraining({ explorationRate: percent === null ? NaN : percent / 100 });
  }

  protected setLearningRate(rate: number | null): void {
    this.settingsStore.updateTraining({ learningRate: rate ?? NaN });
  }

  protected setNearBestTolerance(tolerance: number | null): void {
    this.settingsStore.setNearBestTolerance(tolerance ?? NaN);
  }

  protected setEvaluationTolerance(tolerance: number | null): void {
    this.settingsStore.updateEvaluation({ nearBestTolerance: tolerance ?? NaN });
  }

  protected setEvaluationSelfPlayGames(games: number | null): void {
    this.settingsStore.updateEvaluation({ selfPlayGames: games ?? NaN });
  }

  protected confirmReset(): void {
    const confirmed = window.confirm(
      'Reset the AI? This deletes the AI saved in this browser and starts over with an untrained AI.',
    );
    if (confirmed) {
      void this.modelsService.reset();
    }
  }

  protected async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      await this.modelsService.importModel(file);
    }
  }

  protected async exportFile(): Promise<void> {
    const exported = await this.modelsService.exportModel();
    if (exported) {
      downloadTextFile(exported.fileName, exported.content);
    }
  }
}

function toTrainingPlanRow(phase: TrainingPlanPhase, index: number): TrainingPlanRow {
  const games = phase.sessions * phase.gamesPerSession;
  return {
    name: `${index + 1}. ${phase.name}`,
    games: `${formatNumber(games)} (${formatNumber(phase.sessions)} × ${formatNumber(phase.gamesPerSession)})`,
    exploration: `${Number((phase.explorationRate * 100).toPrecision(15))}%`,
    nearBestTolerance: phase.nearBestTolerance,
    learningRate: phase.learningRate,
  };
}

function toResultRows(results: SelfPlayResults): ResultRow[] {
  return toRows([
    ['Starter wins', results.starterWins],
    ['Second player wins', results.secondPlayerWins],
    ['Draws', results.draws],
  ]);
}

function toOpponentRows(results: OpponentResults): ResultRow[] {
  return toRows([
    ['AI wins', results.wins],
    ['AI losses', results.losses],
    ['Draws', results.draws],
  ]);
}

function toRows(counts: [label: string, count: number][]): ResultRow[] {
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  return counts.map(([label, count]) => ({
    label,
    count,
    percent: total === 0 ? '0%' : `${((count / total) * 100).toFixed(1)}%`,
  }));
}

function toEvaluationGroups(results: EvaluationResult): ResultGroup[] {
  const { starterWins, secondPlayerWins, draws } = results.selfPlay;
  const selfPlayGames = starterWins + secondPlayerWins + draws;
  return [
    {
      title: `Self-play (${formatNumber(selfPlayGames)} games, alternating starters)`,
      rows: toResultRows(results.selfPlay),
    },
    { title: 'Against a random player, AI starts', rows: toOpponentRows(results.asStarter) },
    {
      title: 'Against a random player, AI moves second',
      rows: toOpponentRows(results.asSecondPlayer),
    },
  ];
}

function summarizeEvaluation(results: EvaluationResult): string {
  const selfPlay = results.selfPlay;
  const selfPlayGames = selfPlay.starterWins + selfPlay.secondPlayerWins + selfPlay.draws;
  const allDraws = selfPlay.draws === selfPlayGames;
  const losses = results.asStarter.losses + results.asSecondPlayer.losses;
  if (allDraws && losses === 0) {
    return 'All self-play games were draws and the AI never lost. This is required for perfect play, but does not prove it: the AI may still lose to moves it was not tested against.';
  }
  return 'Not perfect yet: a perfect AI draws every self-play game and never loses.';
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

function downloadTextFile(fileName: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
