// requestAnimationFrame doesn't fire in background tabs, so don't wait longer than this there.
const MAX_WAIT_MS = 100;

/**
 * Resolves after the browser has drawn the page once more, so changes made before the call
 * (such as a disabled button or a progress bar) are visible before long, blocking work starts.
 */
export function waitForNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    // A frame callback runs just before the browser draws; a timeout set there runs after it.
    requestAnimationFrame(() => setTimeout(resolve, 0));
    setTimeout(resolve, MAX_WAIT_MS);
  });
}
