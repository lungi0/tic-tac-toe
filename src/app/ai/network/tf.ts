// The parts of TensorFlow.js the AI uses. The full '@tensorflow/tfjs' bundle
// also includes tfjs-data, which depends on Node built-ins and doesn't build for the browser.
// Register the CPU fallback and the faster browser backend used by this project.
import '@tensorflow/tfjs-backend-cpu';
import '@tensorflow/tfjs-backend-webgl';

export * from '@tensorflow/tfjs-core';
export * from '@tensorflow/tfjs-layers';
