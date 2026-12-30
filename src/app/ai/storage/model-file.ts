import type { GameDefinition } from '../game/game-definition';
import type { ReplayGame } from '../network/replay-buffer';
import { NETWORK_VERSION, type ModelWeights } from '../network/value-network';

const FILE_FORMAT = 'self-play-ai-model';
// 2: the single modelVersion was split into networkVersion and encodingVersion.
const FILE_FORMAT_VERSION = 2;
const REPLAY_BUFFER_FORMAT_VERSION = 1;
const BYTES_PER_FLOAT32 = 4;
const MAX_BYTE = 255;

/** A trained AI as it is saved in the browser and in exported files. */
export interface SavedModel {
  weights: ModelWeights;
  gamesTrained: number;
  savedAt: string;
  /** The games in the AI's replay buffer; empty for files saved without one. */
  replayGames: ReplayGame[];
}

interface WeightSpec {
  name: string;
  shape: number[];
  dtype: 'float32';
}

/** JSON layout of the browser checkpoint and of exported files. */
interface ModelFile {
  format: typeof FILE_FORMAT;
  formatVersion: typeof FILE_FORMAT_VERSION;
  gameId: string;
  /** NETWORK_VERSION of the shared AI code. */
  networkVersion: number;
  /** GameDefinition.encodingVersion of the game. */
  encodingVersion: number;
  savedAt: string;
  gamesTrained: number;
  modelTopology: object;
  weightSpecs: WeightSpec[];
  /** Base64-encoded little-endian float32 values, in weightSpecs order. */
  weightData: string;
  /** Optional; files saved before it existed load with an empty replay buffer. */
  replayBuffer?: ReplayBufferFile;
}

interface ReplayBufferFile {
  formatVersion: typeof REPLAY_BUFFER_FORMAT_VERSION;
  /** Base64-encoded bytes; per game: starter (0 = mark 1, 1 = mark -1), move count, then one byte per action. */
  games: string;
}

type JsonRecord = Record<string, unknown>;

/** Converts checkpoints to and from JSON. The host decides where to store the text. */
export class ModelFileCodec {
  constructor(private readonly game: Pick<GameDefinition, 'id' | 'encodingVersion'>) {}

  serialize(model: SavedModel): string {
    const file: ModelFile = {
      format: FILE_FORMAT,
      formatVersion: FILE_FORMAT_VERSION,
      gameId: this.game.id,
      networkVersion: NETWORK_VERSION,
      encodingVersion: this.game.encodingVersion,
      savedAt: model.savedAt,
      gamesTrained: model.gamesTrained,
      modelTopology: model.weights.modelTopology,
      weightSpecs: model.weights.weightSpecs.map(({ name, shape }) => ({
        name,
        shape,
        dtype: 'float32',
      })),
      weightData: arrayBufferToBase64(model.weights.weightData),
      replayBuffer: {
        formatVersion: REPLAY_BUFFER_FORMAT_VERSION,
        games: arrayBufferToBase64(encodeReplayGames(model.replayGames)),
      },
    };
    return JSON.stringify(file);
  }

  /**
   * Checks a model file's format, game, version, weight sizes, and replay buffer layout. Throws
   * with a readable message. The legality of the replay moves is checked when they are replayed.
   */
  parse(text: string): SavedModel {
    const file = this.parseJson(text);
    this.checkIdentity(file);
    const weightSpecs = this.parseWeightSpecs(file['weightSpecs']);
    const weightData = this.parseWeightData(file['weightData'], weightSpecs);
    return {
      weights: {
        modelTopology: this.parseTopology(file['modelTopology']),
        weightSpecs,
        weightData,
      },
      gamesTrained: this.parseGamesTrained(file['gamesTrained']),
      savedAt: typeof file['savedAt'] === 'string' ? file['savedAt'] : '',
      replayGames: this.parseReplayBuffer(file['replayBuffer']),
    };
  }

  private parseJson(text: string): JsonRecord {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new Error('The file is not valid JSON.');
    }
    if (!isRecord(value)) {
      throw new Error('The file is not an AI model file.');
    }
    return value;
  }

  private checkIdentity(file: JsonRecord): void {
    if (file['format'] !== FILE_FORMAT || file['formatVersion'] !== FILE_FORMAT_VERSION) {
      throw new Error('The file is not an AI model file of a supported format.');
    }
    if (file['gameId'] !== this.game.id) {
      throw new Error(
        `The model is for the game "${String(file['gameId'])}", not "${this.game.id}".`,
      );
    }
    if (file['networkVersion'] !== NETWORK_VERSION) {
      throw new Error(
        `The network version ${String(file['networkVersion'])} is not compatible (expected ${NETWORK_VERSION}).`,
      );
    }
    if (file['encodingVersion'] !== this.game.encodingVersion) {
      throw new Error(
        `The input encoding version ${String(file['encodingVersion'])} is not compatible (expected ${this.game.encodingVersion}).`,
      );
    }
  }

  private parseTopology(value: unknown): object {
    if (!isRecord(value)) {
      throw new Error('The model file has no network topology.');
    }
    return value;
  }

  private parseGamesTrained(value: unknown): number {
    if (!Number.isSafeInteger(value) || (value as number) < 0) {
      throw new Error('The model file has an invalid games-trained count.');
    }
    return value as number;
  }

  private parseWeightSpecs(value: unknown): WeightSpec[] {
    if (!Array.isArray(value) || !value.every(isWeightSpec)) {
      throw new Error('The model file has invalid weight descriptions.');
    }
    return value;
  }

  private parseWeightData(value: unknown, weightSpecs: WeightSpec[]): ArrayBuffer {
    if (typeof value !== 'string') {
      throw new Error('The model file has no weight data.');
    }
    let weightData: ArrayBuffer;
    try {
      weightData = base64ToArrayBuffer(value);
    } catch {
      throw new Error('The model file has corrupt weight data.');
    }
    if (weightData.byteLength !== expectedByteLength(weightSpecs)) {
      throw new Error("The model file's weight data has the wrong size.");
    }
    return weightData;
  }

  private parseReplayBuffer(value: unknown): ReplayGame[] {
    if (value === undefined) {
      return [];
    }
    if (
      !isRecord(value) ||
      value['formatVersion'] !== REPLAY_BUFFER_FORMAT_VERSION ||
      typeof value['games'] !== 'string'
    ) {
      throw new Error('The model file has a replay buffer of an unsupported format.');
    }
    try {
      return decodeReplayGames(new Uint8Array(base64ToArrayBuffer(value['games'])));
    } catch {
      throw new Error('The model file has a corrupt replay buffer.');
    }
  }
}

function encodeReplayGames(games: readonly ReplayGame[]): ArrayBuffer {
  const bytes: number[] = [];
  for (const { starter, actions } of games) {
    if (actions.length > MAX_BYTE || !actions.every(isByte)) {
      throw new Error("The replay buffer can't be saved: a game or an action number is too large.");
    }
    bytes.push(starter === 1 ? 0 : 1, actions.length, ...actions);
  }
  return new Uint8Array(bytes).buffer;
}

function decodeReplayGames(bytes: Uint8Array): ReplayGame[] {
  const games: ReplayGame[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    const starterByte = bytes[offset];
    if (starterByte > 1 || offset + 1 >= bytes.length) {
      throw new Error('Corrupt replay buffer.');
    }
    const end = offset + 2 + bytes[offset + 1];
    if (end > bytes.length) {
      throw new Error('Corrupt replay buffer.');
    }
    games.push({
      starter: starterByte === 0 ? 1 : -1,
      actions: Array.from(bytes.subarray(offset + 2, end)),
    });
    offset = end;
  }
  return games;
}

function isByte(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_BYTE;
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWeightSpec(value: unknown): value is WeightSpec {
  return (
    isRecord(value) &&
    typeof value['name'] === 'string' &&
    value['dtype'] === 'float32' &&
    Array.isArray(value['shape']) &&
    value['shape'].every((size) => Number.isSafeInteger(size) && size >= 0)
  );
}

function expectedByteLength(weightSpecs: WeightSpec[]): number {
  const valueCount = weightSpecs.reduce(
    (sum, spec) => sum + spec.shape.reduce((product, size) => product * size, 1),
    0,
  );
  return valueCount * BYTES_PER_FLOAT32;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
