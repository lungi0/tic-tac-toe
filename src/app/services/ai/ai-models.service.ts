import { inject, Service } from '@angular/core';
import type { SavedModel } from '../../ai';
import {
  AiOperation,
  AiStatusStoreService,
  OperationOutcomeType,
  type OperationOutcome,
} from '../store/ai-status-store.service';
import { ActiveAiService } from './active-ai.service';
import { AiOperationLockService, failure } from './ai-operation-lock.service';
import { ModelStorageService } from './model-storage.service';

export interface ExportedModel {
  fileName: string;
  content: string;
}

/** Restores, saves, imports, exports, and resets the active AI. */
@Service()
export class AiModelsService {
  private readonly activeAiService = inject(ActiveAiService);
  private readonly operationLockService = inject(AiOperationLockService);
  private readonly storageService = inject(ModelStorageService);
  private readonly statusStore = inject(AiStatusStoreService);

  private initialized = false;

  /** Restores the AI saved in this browser, if there is one. Runs only once. */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    await this.operationLockService.run(AiOperation.Restoring, async () => {
      try {
        return this.restoreCheckpoint()
          ? {
              type: OperationOutcomeType.Info,
              text: `Restored the saved AI (${this.describeGamesTrained()}).`,
            }
          : {
              type: OperationOutcomeType.Info,
              text: 'No saved AI yet. Train a new AI or import one from a file.',
            };
      } catch (error) {
        this.statusStore.checkpointChanged(this.storageService.hasCheckpoint());
        return failure('The saved AI could not be restored; using a new, untrained AI', error);
      }
    });
  }

  /** Replaces the active AI with the one saved in this browser. */
  load(): Promise<OperationOutcome> {
    return this.operationLockService.run(AiOperation.Loading, async () => {
      try {
        return this.restoreCheckpoint()
          ? {
              type: OperationOutcomeType.Success,
              text: `Loaded the saved AI (${this.describeGamesTrained()}).`,
            }
          : { type: OperationOutcomeType.Error, text: 'There is no saved AI in this browser.' };
      } catch (error) {
        return failure('The saved AI could not be loaded; the current AI is unchanged', error);
      }
    });
  }

  /** Deletes the saved AI and starts over with a new, untrained AI. */
  reset(): Promise<OperationOutcome> {
    return this.operationLockService.run(AiOperation.Resetting, async () => {
      this.storageService.deleteCheckpoint();
      this.statusStore.checkpointChanged(false);
      this.activeAiService.resetToUntrained();
      this.statusStore.modelReplaced(0);
      return {
        type: OperationOutcomeType.Success,
        text: 'Deleted the saved AI and started a new, untrained AI.',
      };
    });
  }

  /**
   * Saves the active AI in this browser. Throws if it can't be saved, for example when
   * localStorage is full or disabled.
   */
  async saveActiveAi(): Promise<void> {
    const saved = await this.activeAiService.toSavedModel(this.statusStore.gamesTrained());
    this.storageService.writeCheckpoint(saved);
    this.statusStore.modelSaved();
  }

  /** Validates a model file, saves it in this browser, and makes it the active AI. */
  importModel(file: File): Promise<OperationOutcome> {
    return this.operationLockService.run(AiOperation.Importing, async () => {
      try {
        return await this.importFile(file);
      } catch (error) {
        return failure('The file could not be imported; the current AI is unchanged', error);
      }
    });
  }

  /** The active AI as file content, or undefined if it can't be exported right now. */
  async exportModel(): Promise<ExportedModel | undefined> {
    let exported: ExportedModel | undefined;
    await this.operationLockService.run(AiOperation.Exporting, async () => {
      exported = await this.createExport();
      return {
        type: OperationOutcomeType.Success,
        text: `Exported the AI as ${exported.fileName}.`,
      };
    });
    return exported;
  }

  /** Activates the AI saved in this browser. Returns false if there is none. */
  private restoreCheckpoint(): boolean {
    const saved = this.storageService.readCheckpoint();
    this.statusStore.checkpointChanged(saved !== null);
    if (saved) {
      this.activate(saved);
    }
    return saved !== null;
  }

  private async importFile(file: File): Promise<OperationOutcome> {
    const saved = this.storageService.parseFile(await file.text());
    // The file is stored before the AI becomes active, so a failed save changes nothing.
    this.activate(saved, () => this.storageService.writeCheckpoint(saved));
    this.statusStore.checkpointChanged(true);
    return {
      type: OperationOutcomeType.Success,
      text: `Imported and saved the AI (${this.describeGamesTrained()}).`,
    };
  }

  private activate(saved: SavedModel, beforeActivate?: () => void): void {
    this.activeAiService.replaceWith(saved, beforeActivate);
    this.statusStore.modelReplaced(saved.gamesTrained);
  }

  private async createExport(): Promise<ExportedModel> {
    const saved = await this.activeAiService.toSavedModel(this.statusStore.gamesTrained());
    return {
      fileName: this.storageService.exportFileName(),
      content: this.storageService.serializeFile(saved),
    };
  }

  private describeGamesTrained(): string {
    return `${this.statusStore.gamesTrained().toLocaleString('en-US')} games trained`;
  }
}
