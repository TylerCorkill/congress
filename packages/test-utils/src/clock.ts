import { jest } from '@jest/globals';

/** A day of the 119th Congress, the one the fixtures are from. */
export const IN_THE_119TH = Date.UTC(2026, 10, 2, 17);

/**
 * Holds today there, so a test of the current Congress's pages does not fail when the next
 * one begins. Only Date is faked; undo with jest.useRealTimers().
 */
export function holdDate(now: number = IN_THE_119TH) {
  jest.useFakeTimers({
    now,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback'],
  });
}
