// jest-environment-jsdom plus Node's fetch family. jsdom has no fetch/Request/Response/Headers, and RTK Query's
// fetchBaseQuery needs them (stubFetch builds Responses). AbortController/AbortSignal come from Node too, because
// Node's Request rejects a signal made by jsdom's AbortController.
const { default: JSDOMEnvironment } = require('jest-environment-jsdom');

const FROM_NODE = [
  'fetch',
  'Request',
  'Response',
  'Headers',
  'FormData',
  'Blob',
  'ReadableStream',
  'TextEncoder',
  'TextDecoder',
  'AbortController',
  'AbortSignal',
  'structuredClone',
];

class JSDOMWithFetchEnvironment extends JSDOMEnvironment {
  constructor(config, context) {
    super(config, context);
    for (const name of FROM_NODE) {
      if (name in globalThis) {
        Object.defineProperty(this.global, name, { value: globalThis[name], configurable: true, writable: true });
      }
    }
  }
}

module.exports = JSDOMWithFetchEnvironment;
