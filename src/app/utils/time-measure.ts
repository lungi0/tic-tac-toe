/** Measures the time since it was created. */
export class TimeMeasure {
  private readonly startedAt = performance.now();

  /** The time since creation, formatted like "12.3s" or "2m 5.0s". */
  getElapsed(): string {
    return this.formatDuration(performance.now() - this.startedAt);
  }

  /** Formats a duration as seconds with one decimal, for example "12.3s" or "2m 5.0s". */
  private formatDuration(elapsedMs: number): string {
    const totalSeconds = Math.round(elapsedMs / 100) / 10;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = (totalSeconds % 60).toFixed(1);
    return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
  }
}
