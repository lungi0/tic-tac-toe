import { inject, Service } from '@angular/core';
import type { SelfPlayResult, TrainingMetrics } from '../../ai';
import { TimeMeasure } from '../../utils/time-measure';
import { AiSettingsStoreService } from '../store/ai-settings-store.service';
import {
  AiOperation,
  AiStatusStoreService,
  OperationOutcomeType,
  type OperationOutcome,
} from '../store/ai-status-store.service';
import { ActiveAiService } from './active-ai.service';
import { AiModelsService } from './ai-models.service';
import { AiOperationLockService, failure } from './ai-operation-lock.service';

/** Trains the active AI by self-play with the current settings, then saves it in this browser. */
@Service()
export class AiTrainingService {
  private readonly activeAiService = inject(ActiveAiService);
  private readonly operationLockService = inject(AiOperationLockService);
  private readonly modelsService = inject(AiModelsService);
  private readonly settingsStore = inject(AiSettingsStoreService);
  private readonly statusStore = inject(AiStatusStoreService);

  async train(): Promise<OperationOutcome> {
    const error = this.settingsStore.trainingError() ?? this.settingsStore.nearBestToleranceError();
    if (error) {
      return { type: OperationOutcomeType.Error, text: error };
    }
    return this.operationLockService.run(AiOperation.Training, async () => {
      this.statusStore.trainingStarted();
      try {
        return await this.trainAndSave();
      } finally {
        this.statusStore.trainingEnded();
      }
    });
  }

  private async trainAndSave(): Promise<OperationOutcome> {
    const timeMeasure = new TimeMeasure();
    const result = await this.playSelfPlaySessions();
    this.statusStore.trainingGamesPlayed(result.gamesPlayed);
    this.statusStore.operationChanged(AiOperation.Saving);
    return this.save(result.gamesPlayed, timeMeasure.getElapsed());
  }

  private playSelfPlaySessions(): Promise<SelfPlayResult> {
    const { sessions, gamesPerSession, explorationRate, learningRate } =
      this.settingsStore.trainingSettings();
    return this.activeAiService.playSelfPlay({
      sessions,
      gamesPerSession,
      explorationRate,
      learningRate,
      nearBestTolerance: this.settingsStore.nearBestTolerance(),
      onFit: logTrainingMetrics,
      onProgress: (progress) => this.statusStore.trainingProgressed(progress),
    });
  }

  private async save(gamesPlayed: number, elapsed: string): Promise<OperationOutcome> {
    try {
      await this.modelsService.saveActiveAi();
    } catch (error) {
      // localStorage can be full or disabled. Training itself succeeded and the trained AI is
      // still active, so suggest exporting it instead of run()'s "Training failed".
      return failure(
        'Training finished, but the AI could not be saved. Export it to keep it',
        error,
      );
    }
    return {
      type: OperationOutcomeType.Success,
      text: `Trained on ${gamesPlayed} games in ${elapsed} and saved the AI in this browser.`,
    };
  }
}

function logTrainingMetrics({ meanSquaredError, meanAbsoluteError }: TrainingMetrics): void {
  console.log(
    'Loss:',
    Number(meanSquaredError.toFixed(4)),
    'MeanAbsValueError:',
    Number(meanAbsoluteError.toFixed(4)),
  );
}
