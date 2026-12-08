import assert from 'node:assert/strict';
import { shouldShowWatchGoal } from '../src/lib/watchGoal';

assert.equal(shouldShowWatchGoal(600, 10, 8, false), true);
assert.equal(shouldShowWatchGoal(600, 10, 0, false), false, 'All cards green must allow watching');
assert.equal(shouldShowWatchGoal(601, 10, 8, true), false, 'Returning from review must not repeat the reminder');
assert.equal(shouldShowWatchGoal(599, 10, 8, false), false);
console.log('Watch goal: reminder at goal, completed green deck and acknowledged review allow playback.');