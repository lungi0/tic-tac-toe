/**
 * The tuning values of an AiPlayer. They don't change the rules of the game, but they decide how
 * big the network is and how the AI learns, so the best values depend on the game: longer and
 * more complex games usually need a bigger network, a larger memory, and a discount closer to 1.
 *
 * Each game can pass its own config (for tic-tac-toe see tic-tac-toe/ai-config.ts). Values it
 * leaves out are taken from DEFAULT_AI_PLAYER_CONFIG.
 */
export interface AiPlayerConfig {
  /**
   * Number of units in each hidden layer of the network, e.g. [128, 64]. More or bigger layers
   * can learn more complex patterns but train more slowly. Saved models only load into an AI
   * with the same layer sizes.
   */
  readonly hiddenLayers: readonly number[];
  /** How big a step each weight update takes. Too large is unstable, too small is slow. */
  readonly learningRate: number;
  /** Number of positions the network learns from in one update ("batch"). */
  readonly batchSize: number;
  /** Batches per training step: each step learns from batchSize × batchesPerTraining positions. */
  readonly batchesPerTraining: number;
  /** After this many training steps, the frozen target network is refreshed. */
  readonly targetSyncInterval: number;
  /**
   * Multiplies a score each time it is passed one move back towards the start of the game
   * (between 0 and 1). It makes quick wins score higher than slow ones. Use a value closer to 1
   * for longer games: after n moves a win is worth futureValueDiscount^n.
   */
  readonly futureValueDiscount: number;
  /** Maximum number of remembered self-play positions; the oldest are replaced first. */
  readonly replayBufferSize: number;
}

/**
 * The values this AI was developed and measured with on tic-tac-toe. They are a working
 * starting point, not tuned for other games: for Connect 4, pass at least a discount closer to 1
 * and a larger replay buffer (see development.md, "Reuse the AI for Connect 4").
 */
export const DEFAULT_AI_PLAYER_CONFIG: AiPlayerConfig = {
  hiddenLayers: [128, 64],
  learningRate: 0.001,
  batchSize: 64,
  batchesPerTraining: 16,
  targetSyncInterval: 10,
  futureValueDiscount: 0.95,
  replayBufferSize: 20_000,
};

/** The defaults with the given values replaced; checked with validateAiPlayerConfig(). */
export function resolveAiPlayerConfig(overrides: Partial<AiPlayerConfig> = {}): AiPlayerConfig {
  const config = { ...DEFAULT_AI_PLAYER_CONFIG, ...overrides };
  validateAiPlayerConfig(config);
  return config;
}

/** Throws a readable error if a value is out of range. */
export function validateAiPlayerConfig(config: AiPlayerConfig): void {
  const problems: string[] = [];
  if (config.hiddenLayers.length === 0 || !config.hiddenLayers.every(isPositiveInteger)) {
    problems.push('hiddenLayers must contain at least one positive whole number');
  }
  if (!(config.learningRate > 0)) {
    problems.push('learningRate must be greater than 0');
  }
  for (const key of ['batchSize', 'batchesPerTraining', 'targetSyncInterval'] as const) {
    if (!isPositiveInteger(config[key])) {
      problems.push(`${key} must be a positive whole number`);
    }
  }
  if (!(config.futureValueDiscount > 0 && config.futureValueDiscount <= 1)) {
    problems.push('futureValueDiscount must be greater than 0 and at most 1');
  }
  if (!isPositiveInteger(config.replayBufferSize) || config.replayBufferSize < config.batchSize) {
    problems.push('replayBufferSize must be a whole number of at least batchSize');
  }
  if (problems.length > 0) {
    throw new Error(`Invalid AI player config: ${problems.join('; ')}.`);
  }
}

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}
