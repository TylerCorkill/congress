// Runs in each test environment of the expo project, after the shared setup.
//
// Every test store is a real RTK Query store, and each query it caches schedules a `keepUnusedDataFor` timer
// (60 s by default) to drop the data once nothing reads it. Those timers outlive the test and would keep a plain
// `jest` run alive for a minute after the last test. Unref the long ones: they still fire if the process is
// running anyway, but they no longer hold it open.
const realSetTimeout = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => {
  const timer = realSetTimeout(fn, ms, ...args);
  if (ms >= 1000 && typeof timer?.unref === 'function') timer.unref();
  return timer;
};

// React Native's jest preset schedules animation frames with `setTimeout(() => callback(jest.now()), 0)`. One that is
// still pending when a test file finishes fires after the environment is torn down, and `jest.now()` then throws
// ("You are trying to access a property or method of the Jest environment after it has been torn down"). Same
// timing, but the timestamp comes from `Date.now()` (which jest's fake timers also control), so nothing touches `jest`.
global.requestAnimationFrame = (callback) => setTimeout(() => callback(Date.now()), 0);
