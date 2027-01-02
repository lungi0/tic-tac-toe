import * as tf from './tf';

// Increase when the network's output, kind of layers, or the meaning of its score changes; saved
// weights of another version are rejected. Changes to a game's input encoding are tracked
// separately by GameDefinition.encodingVersion. Different hidden layer sizes don't need a new
// version: they are detected from the saved weights.
export const NETWORK_VERSION = 1;

export interface ValueNetworkOptions {
  /** Number of values per position; GameDefinition.inputSize. */
  inputSize: number;
  /** Units per hidden layer; see AiPlayerConfig.hiddenLayers. */
  hiddenLayers: readonly number[];
  /** Leave out for a network that only predicts and is never trained (the target network). */
  learningRate?: number;
}

export interface ModelWeights {
  modelTopology: object;
  weightSpecs: tf.io.WeightsManifestEntry[];
  weightData: ArrayBuffer;
}

export interface TrainingMetrics {
  meanSquaredError: number;
  meanAbsoluteError: number;
}

/**
 * The neural network that scores positions. All TensorFlow.js code lives in this class; the rest
 * of the AI only passes in plain arrays of numbers and gets plain numbers back.
 *
 * In short: the network is a chain of layers. Each layer multiplies its input numbers by learned
 * weights, adds learned offsets, and passes the result on. Training ("fit") compares the
 * network's outputs with the desired outputs ("targets") and adjusts the weights slightly to
 * reduce the difference. Repeating this many times makes the predictions better.
 */
export class ValueNetwork {
  private readonly model: tf.LayersModel;
  /** Undefined for a network that only predicts (the target network). */
  private learningRate: number | undefined;

  constructor({ inputSize, hiddenLayers, learningRate }: ValueNetworkOptions) {
    // "dense" means every input is connected to every unit of the layer. The hidden layers sit
    // between the input and the output. More units can learn more, but train more slowly.
    // ReLU replaces negative values with 0; without such a step, stacked layers could only learn
    // simple straight-line relationships.
    const layers = hiddenLayers.map((units, index) =>
      tf.layers.dense({
        ...(index === 0 ? { inputShape: [inputSize] } : {}),
        units,
        activation: 'relu',
      }),
    );
    // One score per position. tanh keeps it between -1 (loss) and +1 (win).
    layers.push(tf.layers.dense({ units: 1, activation: 'tanh' }));
    this.model = tf.sequential({ layers });

    if (learningRate !== undefined) {
      this.compile(learningRate);
    }
  }

  /**
   * Changes the step size of future weight updates. Starts a new optimizer, so Adam's running
   * averages of past updates start over; the weights are kept. Does nothing if the rate is
   * unchanged.
   */
  setLearningRate(learningRate: number): void {
    if (this.learningRate === undefined) {
      throw new Error('This network only predicts and has no learning rate.');
    }
    if (learningRate === this.learningRate) {
      return;
    }
    this.model.optimizer.dispose();
    this.compile(learningRate);
  }

  /** Scores several positions at once: one input row per position, one score per row. */
  predict(inputs: number[][]): number[] {
    // A tensor holds numbers in TensorFlow's own memory. tidy releases temporary tensors
    // after the scores have been copied to a normal JavaScript array.
    return tf.tidy(() => {
      const predictions = this.model.predict(tf.tensor2d(inputs)) as tf.Tensor2D;
      return Array.from(predictions.dataSync());
    });
  }

  /** Adjusts the weights so the predictions for `inputs` move towards `targets`. */
  async fit(inputs: number[][], targets: number[][], batchSize: number): Promise<TrainingMetrics> {
    // Tensors are not freed automatically; they are disposed in the finally block below.
    const [inputTensor, targetTensor] = tf.tidy(() => [tf.tensor2d(inputs), tf.tensor2d(targets)]);
    try {
      // One epoch means one pass over the sampled examples, updating after each batch.
      const { history } = await this.model.fit(inputTensor, targetTensor, {
        epochs: 1,
        batchSize,
        shuffle: true,
      });
      return {
        meanSquaredError: Number(history['loss']?.[0] ?? NaN),
        meanAbsoluteError: Number(history[meanAbsValueError.name]?.[0] ?? NaN),
      };
    } finally {
      tf.dispose([inputTensor, targetTensor]);
    }
  }

  copyWeightsFrom(source: ValueNetwork): void {
    this.model.setWeights(source.model.getWeights());
  }

  async exportWeights(): Promise<ModelWeights> {
    const namedWeights = this.model.weights.map((weight, i) => ({
      name: `weight_${i}`,
      tensor: weight.read(),
    }));
    const { data, specs } = await tf.io.encodeWeights(namedWeights);
    return {
      modelTopology: this.model.toJSON(null, false) as object,
      weightSpecs: specs,
      weightData: data,
    };
  }

  /** Rejects weights that don't fit this network's layout or that contain NaN/Infinity. */
  loadWeights({ weightSpecs, weightData }: ModelWeights): void {
    const expectedShapes = this.model.weights.map((weight) => weight.shape);
    const names = new Set(weightSpecs.map((spec) => spec.name));
    const matches =
      weightSpecs.length === expectedShapes.length &&
      names.size === weightSpecs.length &&
      weightSpecs.every(
        (spec, index) => spec.dtype === 'float32' && sameShape(spec.shape, expectedShapes[index]),
      );
    if (!matches) {
      throw new Error(
        `The saved model's network layout (hidden layers ${describeHiddenLayers(weightSpecs)}) ` +
          `doesn't match this AI (${describeHiddenLayers(this.model.weights)}).`,
      );
    }

    const decoded = tf.io.decodeWeights(weightData, weightSpecs);
    try {
      const tensors = weightSpecs.map((spec) => decoded[spec.name]);
      if (!tensors.every((tensor) => Array.from(tensor.dataSync()).every(Number.isFinite))) {
        throw new Error('The model contains invalid weights.');
      }
      this.model.setWeights(tensors);
    } finally {
      tf.dispose(Object.values(decoded));
    }
  }

  private compile(learningRate: number): void {
    // Adam is a common method for adjusting the weights; the learning rate controls the step
    // size. "meanSquaredError" is the error to reduce: the average of (prediction − target)².
    this.model.compile({
      optimizer: tf.train.adam(learningRate),
      loss: 'meanSquaredError',
      metrics: [meanAbsValueError],
    });
    this.learningRate = learningRate;
  }

  /** Frees TensorFlow memory (on the GPU in the browser). The network can't be used afterwards. */
  dispose(): void {
    this.model.optimizer?.dispose();
    this.model.dispose();
  }
}

function meanAbsValueError(expected: tf.Tensor, predicted: tf.Tensor): tf.Tensor {
  return tf.mean(tf.abs(tf.sub(predicted, expected)));
}

/**
 * Reads the hidden layer sizes from weight shapes. Each dense layer has a 2-D weight matrix
 * [inputs, units]; the last one is the output layer.
 */
function describeHiddenLayers(weights: readonly { shape: readonly (number | null)[] }[]): string {
  const units = weights.filter(({ shape }) => shape.length === 2).map(({ shape }) => shape[1]);
  return units.length > 1 ? units.slice(0, -1).join(' → ') : 'unknown';
}

function sameShape(a: readonly (number | null)[], b: readonly (number | null)[]): boolean {
  return a.length === b.length && a.every((size, index) => size === b[index]);
}
