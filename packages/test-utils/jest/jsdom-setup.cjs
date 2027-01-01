// Setup for the jsdom preset: the browser APIs jsdom lacks, and jest-dom matchers.
require('@testing-library/jest-dom/jest-globals');

// findBy* and waitFor give up after 5 s, not 1 s: a busy machine or CI runner can take longer than
// that to render a long list. A passing test still goes on as soon as the element is there.
require('@testing-library/dom').configure({ asyncUtilTimeout: 5000 });

// ResizeObserver: records instances; `ResizeObserver.trigger(width, height)` fires every observer's callback.
class ResizeObserverStub {
  static instances = [];
  static trigger(width = 600, height = 400) {
    for (const ro of ResizeObserverStub.instances) {
      const entries = [...ro.targets].map((target) => ({
        target,
        contentRect: { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0 },
      }));
      ro.callback(entries, ro);
    }
  }
  constructor(callback) {
    this.callback = callback;
    this.targets = new Set();
    ResizeObserverStub.instances.push(this);
  }
  observe(target) {
    this.targets.add(target);
  }
  unobserve(target) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
  }
}
globalThis.ResizeObserver = ResizeObserverStub;

// jsdom has no layout: every element measures 600 x 400. Tests may redefine these on HTMLElement.prototype.
for (const [name, size] of [
  ['clientWidth', 600],
  ['clientHeight', 400],
]) {
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => size });
}

// matchMedia: matches nothing by default; assign `window.matchMedia` in a test for a query that should match.
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  writable: true,
  value: (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }),
});

Element.prototype.scrollIntoView = function scrollIntoView() {};
window.scrollTo = () => {};
