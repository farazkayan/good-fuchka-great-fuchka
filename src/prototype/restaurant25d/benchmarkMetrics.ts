/**
 * Pure frame-time telemetry aggregator used both by the 2.5D prototype HUD
 * and the automated 60-second production-build comparison harness.
 */
export interface FrameTimeSummary {
  readonly sampleCount: number;
  readonly durationMs: number;
  readonly avgFps: number;
  readonly meanFrameMs: number;
  readonly medianFrameMs: number;
  readonly p95FrameMs: number;
  readonly p99FrameMs: number;
  readonly maxFrameMs: number;
  readonly minFrameMs: number;
}

export function percentileSorted(
  sorted: readonly number[],
  p: number,
): number {
  if (sorted.length === 0) return 0;
  const clamped = Math.max(0, Math.min(1, p));
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(clamped * sorted.length) - 1),
  );
  return sorted[idx]!;
}

export function summarizeFrameTimes(
  frameDeltasMs: readonly number[],
): FrameTimeSummary {
  if (frameDeltasMs.length === 0) {
    return {
      sampleCount: 0,
      durationMs: 0,
      avgFps: 0,
      meanFrameMs: 0,
      medianFrameMs: 0,
      p95FrameMs: 0,
      p99FrameMs: 0,
      maxFrameMs: 0,
      minFrameMs: 0,
    };
  }

  let totalMs = 0;
  for (let i = 0; i < frameDeltasMs.length; i++) {
    totalMs += frameDeltasMs[i]!;
  }
  const sorted = [...frameDeltasMs].sort((a, b) => a - b);
  const meanMs = totalMs / frameDeltasMs.length;
  const avgFps = meanMs > 0 ? 1000 / meanMs : 0;

  return {
    sampleCount: frameDeltasMs.length,
    durationMs: Number(totalMs.toFixed(1)),
    avgFps: Number(avgFps.toFixed(2)),
    meanFrameMs: Number(meanMs.toFixed(2)),
    medianFrameMs: Number(percentileSorted(sorted, 0.5).toFixed(2)),
    p95FrameMs: Number(percentileSorted(sorted, 0.95).toFixed(2)),
    p99FrameMs: Number(percentileSorted(sorted, 0.99).toFixed(2)),
    maxFrameMs: Number(sorted[sorted.length - 1]!.toFixed(2)),
    minFrameMs: Number(sorted[0]!.toFixed(2)),
  };
}
