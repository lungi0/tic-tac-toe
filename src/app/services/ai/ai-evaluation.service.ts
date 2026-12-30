import { inject, Service } from '@angular/core';
import type { EvaluationResult } from '../../ai';
import { EVALUATION_RANDOM_GAMES_PER_SIDE } from '../../settings/evaluation-settings';
import { TimeMeasure } from '../../utils/time-measure';
import { AiSettingsStoreService } from '../store/ai-settings-store.service';
import {
  AiOperation,
  AiStatusStoreService,
  OperationOutcomeType,
  type OperationOutcome,
} from '../store/ai-status-store.service';
import { ActiveAiService } from './active-ai.service';
import { AiOperationLockService } from './ai-operation-lock.service';

/**
 * Tests the active AI with the evaluation settings, without changing it: no exploration,
 * nothing recorded or trained. Can run during a Play match, which only reads the AI too.
 */
@Service()
export class AiEvaluationService {
  private readonly activeAiService = inject(ActiveAiService);
  private readonly operationLockService = inject(AiOperationLockService);
  private readonly settingsStore = inject(AiSettingsStoreService);
  private readonly statusStore = inject(AiStatusStoreService);

  async evaluate(): Promise<OperationOutcome> {
    const error = this.settingsStore.evaluationError();
    if (error) {
      return { type: OperationOutcomeType.Error, text: error };
    }
    return this.operationLockService.run(AiOperation.Evaluating, async () => {
      this.statusStore.evaluationStarted();
      let results: EvaluationResult | undefined;
      try {
        const timeMeasure = new TimeMeasure();
        results = await this.runEvaluation();
        const elapsed = timeMeasure.getElapsed();
        return {
          type: OperationOutcomeType.Success,
          text: `Evaluated the AI in ${elapsed}. The AI was not changed.`,
        };
      } finally {
        this.statusStore.evaluationEnded(results);
      }
    });
  }

  private runEvaluation(): Promise<EvaluationResult> {
    const { selfPlayGames, nearBestTolerance } = this.settingsStore.evaluationSettings();
    return this.activeAiService.evaluate({
      selfPlayGames,
      opponentGamesPerSide: EVALUATION_RANDOM_GAMES_PER_SIDE,
      nearBestTolerance,
      onProgress: (progress) => this.statusStore.evaluationProgressed(progress),
    });
  }
}
