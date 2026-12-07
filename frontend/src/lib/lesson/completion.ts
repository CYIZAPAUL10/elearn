export const COMPLETE_AT = 0.9;

// True once the learner has reached 90% of the video's runtime.
export function reachedThreshold(current: number, duration: number): boolean {
  return Number.isFinite(duration) && duration > 0 && current / duration >= COMPLETE_AT;
}