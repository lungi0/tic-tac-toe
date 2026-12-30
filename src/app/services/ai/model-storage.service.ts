import { inject, Service } from '@angular/core';
import { ModelFileCodec, type SavedModel } from '../../ai';
import { GAME_DEFINITION } from '../../game/game-token';

/** Connects the portable checkpoint format to browser storage and model files. */
@Service()
export class ModelStorageService {
  private readonly game = inject(GAME_DEFINITION);
  private readonly gameId = this.game.id;
  private readonly storageKey = `self-play-ai/${this.gameId}/checkpoint`;
  private readonly codec = new ModelFileCodec(this.game);

  hasCheckpoint(): boolean {
    return localStorage.getItem(this.storageKey) !== null;
  }

  readCheckpoint(): SavedModel | null {
    const text = localStorage.getItem(this.storageKey);
    return text === null ? null : this.codec.parse(text);
  }

  /** Replaces the checkpoint in one write, so a failed save keeps the previous one. */
  writeCheckpoint(model: SavedModel): void {
    localStorage.setItem(this.storageKey, this.codec.serialize(model));
  }

  deleteCheckpoint(): void {
    localStorage.removeItem(this.storageKey);
  }

  /** Reads an exported model file. Throws if it is invalid or belongs to another game. */
  parseFile(content: string): SavedModel {
    return this.codec.parse(content);
  }

  serializeFile(model: SavedModel): string {
    return this.codec.serialize(model);
  }

  exportFileName(): string {
    const date = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    return `${this.gameId}-ai-${date}.json`;
  }
}
