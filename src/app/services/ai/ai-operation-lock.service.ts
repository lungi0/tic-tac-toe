import { inject, Service } from '@angular/core';
import { waitForNextPaint } from '../../utils/next-paint';
import {
  AiOperation,
  AiStatusStoreService,
  OperationOutcomeType,
  type OperationOutcome,
} from '../store/ai-status-store.service';

// These replace or change the active AI, so they can't run while a Play match uses it.
const MODEL_CHANGING_OPERATIONS: ReadonlySet<AiOperation> = new Set<AiOperation>([
  AiOperation.Restoring,
  AiOperation.Loading,
  AiOperation.Resetting,
  AiOperation.Training,
  AiOperation.Importing,
]);

/** An error outcome with the error's reason. Also logs the full error to the console. */
export function failure(context: string, error: unknown): OperationOutcome {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(context, error);
  return { type: OperationOutcomeType.Error, text: `${context}: ${reason}` };
}

/**
 * Lock for the active AI. Only one AI operation (training, evaluating, loading, saving, …) runs
 * at a time, and operations that change the AI can't run while a Play match uses it.
 * Matches reserve the AI with `reserveForMatch()` and release it with `releaseMatch()`.
 * Also reports the running operation and its outcome to AiStatusStoreService.
 */
@Service()
export class AiOperationLockService {
  private readonly statusStore = inject(AiStatusStoreService);

  /**
   * Takes the lock, runs `work`, and releases the lock when `work` finishes or throws.
   * Does not wait or queue: if another operation runs, or a Play match uses the AI and
   * `operation` changes it, returns an error outcome without running `work`.
   * A thrown error becomes an error outcome named after the operation, e.g. "Training failed:
   * …", so `work` only needs to catch errors it handles differently. Returns the outcome, which
   * is also recorded as the last outcome in AiStatusStoreService.
   *
   * To show another operation while `work` runs (such as saving after training), `work` calls
   * `AiStatusStoreService.operationChanged()`.
   */
  async run(
    operation: AiOperation,
    work: () => Promise<OperationOutcome>,
  ): Promise<OperationOutcome> {
    if (!this.canStart(operation)) {
      return this.refusal();
    }
    this.statusStore.operationStarted(operation);
    let outcome: OperationOutcome;
    try {
      // Show the running operation before work that may block the page for a while, such as
      // the first training session (TensorFlow.js prepares the GPU on first use).
      await waitForNextPaint();
      outcome = await work();
    } catch (error) {
      outcome = failure(`${capitalize(operation)} failed`, error);
    }
    this.statusStore.operationFinished(outcome);
    return outcome;
  }

  /** Reserves the AI for a Play match. Returns false while an operation runs. */
  reserveForMatch(): boolean {
    if (this.statusStore.isBusy()) {
      return false;
    }
    this.statusStore.matchStarted();
    return true;
  }

  releaseMatch(): void {
    this.statusStore.matchEnded();
  }

  private canStart(operation: AiOperation): boolean {
    return MODEL_CHANGING_OPERATIONS.has(operation)
      ? this.statusStore.canChangeModel()
      : !this.statusStore.isBusy();
  }

  private refusal(): OperationOutcome {
    const text = this.statusStore.isBusy()
      ? 'Another AI operation is running. Try again when it has finished.'
      : 'A Play match is using the AI. Try again when it has finished.';
    return { type: OperationOutcomeType.Error, text };
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
