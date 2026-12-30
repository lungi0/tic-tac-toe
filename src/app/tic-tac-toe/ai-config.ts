import type { AiPlayerConfig } from '../ai';

/**
 * AI tuning for tic-tac-toe. Headless runs with these values often reached 100% self-play draws
 * after about 2,100 games. A game lasts at most 9 moves, so 20,000 positions hold the last
 * couple of thousand games, and a discount of 0.95 still leaves 0.95^8 ≈ 0.66 of a win's value
 * at the first move.
 */
export const TIC_TAC_TOE_AI_CONFIG: AiPlayerConfig = {
  hiddenLayers: [128, 64],
  learningRate: 0.001,
  batchSize: 64,
  batchesPerTraining: 16,
  targetSyncInterval: 10,
  futureValueDiscount: 0.95,
  replayBufferSize: 20_000,
};
