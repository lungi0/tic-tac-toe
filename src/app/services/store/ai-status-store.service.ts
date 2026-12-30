import { computed, Service, signal } from '@angular/core';
import type {
  EvaluationProgress,
  EvaluationResult,
  SelfPlayProgress,
  SelfPlayResults,
} from '../../ai';

export enum AiOperation {
  Restoring = 'restoring',
  Loading = 'loading',
  Resetting = 'resetting',
  Training = 'training',
  Saving = 'saving',
  Evaluating = 'evaluating',
  Importing = 'importing',
  Exporting = 'exporting',
}

export enum OperationOutcomeType {
  Info = 'info',
  Success = 'success',
  Error = 'error',
}

/** What an AI operation achieved, as a message for the user. */
export interface OperationOutcome {
  type: OperationOutcomeType;
  text: string;
}

/**
 * Data store for the state of the active AI and its operations: what it is, what runs, how
 * the last operation ended, and the latest training and evaluation results. The AI services
 * report what happened through its methods; the screens read it.
 */
@Service()
export class AiStatusStoreService {
  private readonly gamesTrainedCount = signal(0);
  private readonly unsavedChanges = signal(false);
  private readonly checkpointSaved = signal(false);
  private readonly runningOperation = signal<AiOperation | undefined>(undefined);
  private readonly outcome = signal<OperationOutcome | undefined>(undefined);
  private readonly matchRunning = signal(false);
  private readonly currentTrainingProgress = signal<SelfPlayProgress | undefined>(undefined);
  private readonly lastTrainingResults = signal<SelfPlayResults | undefined>(undefined);
  private readonly currentEvaluationProgress = signal<EvaluationProgress | undefined>(undefined);
  private readonly lastEvaluationResults = signal<EvaluationResult | undefined>(undefined);

  /** Self-play games the active AI has played in training. */
  readonly gamesTrained = this.gamesTrainedCount.asReadonly();
  /** True if the active AI has training that is not saved in the browser. */
  readonly isUnsaved = this.unsavedChanges.asReadonly();
  /** True if an AI is saved in this browser. */
  readonly hasCheckpoint = this.checkpointSaved.asReadonly();
  /** The running operation, if any. */
  readonly currentOperation = this.runningOperation.asReadonly();
  /** Outcome of the last finished operation; cleared when the next one starts. */
  readonly lastOutcome = this.outcome.asReadonly();
  /** True while a Play match uses the AI. */
  readonly matchInProgress = this.matchRunning.asReadonly();
  readonly trainingProgress = this.currentTrainingProgress.asReadonly();
  /** Results of the running or last training run of the active AI. */
  readonly trainingResults = this.lastTrainingResults.asReadonly();
  readonly evaluationProgress = this.currentEvaluationProgress.asReadonly();
  /** Results of the last evaluation of the active AI. */
  readonly evaluationResults = this.lastEvaluationResults.asReadonly();

  readonly isBusy = computed(() => this.currentOperation() !== undefined);
  /** False while an operation runs or a Play match uses the AI. */
  readonly canChangeModel = computed(() => !this.isBusy() && !this.matchInProgress());

  operationStarted(operation: AiOperation): void {
    this.runningOperation.set(operation);
    this.outcome.set(undefined);
  }

  /** The running operation turned into another one, such as saving after training. */
  operationChanged(operation: AiOperation): void {
    this.runningOperation.set(operation);
  }

  operationFinished(outcome: OperationOutcome): void {
    this.runningOperation.set(undefined);
    this.outcome.set(outcome);
  }

  matchStarted(): void {
    this.matchRunning.set(true);
  }

  matchEnded(): void {
    this.matchRunning.set(false);
  }

  /** Another AI became active; results of the previous one no longer apply. */
  modelReplaced(gamesTrained: number): void {
    this.gamesTrainedCount.set(gamesTrained);
    this.unsavedChanges.set(false);
    this.clearResults();
  }

  checkpointChanged(exists: boolean): void {
    this.checkpointSaved.set(exists);
  }

  modelSaved(): void {
    this.checkpointSaved.set(true);
    this.unsavedChanges.set(false);
  }

  /**
   * The AI is about to change: it counts as unsaved until `modelSaved()`, and the previous
   * training and evaluation results no longer apply.
   */
  trainingStarted(): void {
    this.unsavedChanges.set(true);
    this.clearResults();
  }

  trainingProgressed(progress: SelfPlayProgress): void {
    this.currentTrainingProgress.set(progress);
    this.lastTrainingResults.set(progress.results);
  }

  /** Self-play finished; the active AI has played `gamesPlayed` more games. */
  trainingGamesPlayed(gamesPlayed: number): void {
    this.gamesTrainedCount.update((total) => total + gamesPlayed);
  }

  trainingEnded(): void {
    this.currentTrainingProgress.set(undefined);
  }

  evaluationStarted(): void {
    this.lastEvaluationResults.set(undefined);
  }

  evaluationProgressed(progress: EvaluationProgress): void {
    this.currentEvaluationProgress.set(progress);
  }

  /** Ends an evaluation; `results` is undefined if it failed. */
  evaluationEnded(results: EvaluationResult | undefined): void {
    this.currentEvaluationProgress.set(undefined);
    this.lastEvaluationResults.set(results);
  }

  private clearResults(): void {
    this.lastTrainingResults.set(undefined);
    this.lastEvaluationResults.set(undefined);
  }
}
