/** A daily reminder, not an indefinitely repeating playback restriction. */
export function shouldShowWatchGoal(seconds: number, goal: number, pendingWords: number, acknowledged: boolean): boolean {
  return seconds >= Math.max(1, goal) * 60 && pendingWords > 0 && !acknowledged;
}