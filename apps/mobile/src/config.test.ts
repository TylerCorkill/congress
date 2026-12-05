import { afterEach, describe, expect, jest, test } from '@jest/globals';

const KEY = 'EXPO_PUBLIC_API_ORIGIN';
const saved = process.env[KEY];
const savedDev = (globalThis as { __DEV__?: boolean }).__DEV__;
afterEach(() => {
  if (saved === undefined) delete process.env[KEY];
  else process.env[KEY] = saved;
  (globalThis as { __DEV__?: boolean }).__DEV__ = savedDev;
  jest.dontMock('expo-constants');
});

type Env = { origin?: string; dev: boolean; os: 'ios' | 'android'; hostUri?: string; version?: string };

/** Loads src/config.ts fresh under this environment. */
function load({ origin, dev, os, hostUri, version }: Env) {
  if (origin === undefined) delete process.env[KEY];
  else process.env[KEY] = origin;
  (globalThis as { __DEV__?: boolean }).__DEV__ = dev;
  const setApiOrigin = jest.fn();
  jest.doMock('@congress/api/base', () => ({ setApiOrigin }));
  jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { hostUri, version } } }));
  let mod!: typeof import('./config');
  jest.isolateModules(() => {
     
    const { Platform } = require('react-native') as typeof import('react-native');
    Platform.OS = os;
     
    mod = require('./config');
  });
  return { mod, setApiOrigin };
}

describe('API origin', () => {
  test('EXPO_PUBLIC_API_ORIGIN wins, without trailing slashes', () => {
    const { mod, setApiOrigin } = load({ origin: 'https://api.example.com//', dev: true, os: 'ios', hostUri: '192.168.1.5:8081' });
    expect(mod.API_ORIGIN).toBe('https://api.example.com');
    expect(setApiOrigin).toHaveBeenCalledWith('https://api.example.com', 'mobile/0.0.0');
  });

  test('development: a device reaches the Metro host on port 3000', () => {
    expect(load({ dev: true, os: 'ios', hostUri: '192.168.1.5:8081' }).mod.API_ORIGIN).toBe('http://192.168.1.5:3000');
  });

  test('development: localhost Metro host on iOS is localhost', () => {
    expect(load({ dev: true, os: 'ios', hostUri: 'localhost:8081' }).mod.API_ORIGIN).toBe('http://localhost:3000');
    expect(load({ dev: true, os: 'ios', hostUri: '127.0.0.1:8081' }).mod.API_ORIGIN).toBe('http://localhost:3000');
    expect(load({ dev: true, os: 'ios' }).mod.API_ORIGIN).toBe('http://localhost:3000');
  });

  test('development: the Android emulator reaches the host at 10.0.2.2', () => {
    expect(load({ dev: true, os: 'android', hostUri: 'localhost:8081' }).mod.API_ORIGIN).toBe('http://10.0.2.2:3000');
  });

  test('a release build without the variable has no origin', () => {
    expect(load({ dev: false, os: 'ios', hostUri: '192.168.1.5:8081' }).mod.API_ORIGIN).toBe('');
  });

  test('the client id carries the app version', () => {
    const { mod } = load({ origin: 'https://x.test', dev: false, os: 'ios', version: '2.3.4' });
    expect(mod.CLIENT_ID).toBe('mobile/2.3.4');
    expect(mod.DEV_API_PORT).toBe(3000);
  });
});
