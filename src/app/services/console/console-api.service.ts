import { inject, Service } from '@angular/core';
import { AiEvaluationService } from '../ai/ai-evaluation.service';
import { AiModelsService } from '../ai/ai-models.service';
import { AiTrainingService } from '../ai/ai-training.service';
import { GameMasterService } from '../play/game-master.service';
import { AiSettingsStoreService } from '../store/ai-settings-store.service';
import { AiStatusStoreService, OperationOutcomeType } from '../store/ai-status-store.service';
import { PlayStoreService } from '../store/play-store.service';

declare global {
  interface Window {
    ttt: unknown;
  }
}

/** Exposes the data stores and the AI and Play commands as `window.ttt` for the browser console. */
@Service()
export class ConsoleApiService {
  private readonly settingsStore = inject(AiSettingsStoreService);
  private readonly statusStore = inject(AiStatusStoreService);
  private readonly playStore = inject(PlayStoreService);
  private readonly modelsService = inject(AiModelsService);
  private readonly trainingService = inject(AiTrainingService);
  private readonly evaluationService = inject(AiEvaluationService);
  private readonly gameMasterService = inject(GameMasterService);

  expose(): void {
    window.ttt = this.createApi();
  }

  private createApi() {
    const {
      settingsStore,
      statusStore,
      playStore,
      modelsService,
      trainingService,
      evaluationService,
      gameMasterService,
    } = this;
    return {
      aiSettings: settingsStore,
      aiStatus: statusStore,
      play: playStore,
      models: modelsService,
      gameMaster: gameMasterService,
      /**
       * Same as Train in AI settings (including the autosave); optionally sets the counts first.
       * Resolves with the outcome.
       */
      train: (sessions?: number | string, gamesPerSession?: number | string) => {
        if (sessions !== undefined) {
          settingsStore.updateTraining({ sessions: Number(sessions) });
        }
        if (gamesPerSession !== undefined) {
          settingsStore.updateTraining({ gamesPerSession: Number(gamesPerSession) });
        }
        return trainingService.train();
      },
      /** Same as Evaluate in AI settings; resolves with the results, or the error outcome. */
      evaluate: async () => {
        const outcome = await evaluationService.evaluate();
        return outcome.type === OperationOutcomeType.Success
          ? statusStore.evaluationResults()
          : outcome;
      },
      get explorationRate() {
        return settingsStore.trainingSettings().explorationRate;
      },
      set explorationRate(rate: number) {
        settingsStore.updateTraining({ explorationRate: rate });
      },
      get learningRate() {
        return settingsStore.trainingSettings().learningRate;
      },
      set learningRate(rate: number) {
        settingsStore.updateTraining({ learningRate: rate });
      },
      get evaluationTolerance() {
        return settingsStore.evaluationSettings().nearBestTolerance;
      },
      set evaluationTolerance(tolerance: number) {
        settingsStore.updateEvaluation({ nearBestTolerance: tolerance });
      },
      get evaluationSelfPlayGames() {
        return settingsStore.evaluationSettings().selfPlayGames;
      },
      set evaluationSelfPlayGames(games: number) {
        settingsStore.updateEvaluation({ selfPlayGames: games });
      },
      get nearBestTolerance() {
        return settingsStore.nearBestTolerance();
      },
      set nearBestTolerance(tolerance: number) {
        settingsStore.setNearBestTolerance(tolerance);
      },
    };
  }
}
