import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { setApiOrigin } from '@congress/api/base';

// Where the app's API is: the web app's /api routes (the congress.gov proxy, the Senate
// endpoints, /api/config). The key stays on that server.
//
// EXPO_PUBLIC_API_ORIGIN (inlined at bundle time; apps/mobile/.env.local or the shell)
// wins. Without it a development build uses the web dev server on the machine running
// Metro, port 3000: the host Metro is reached at (a LAN IP on a device), else localhost on
// the iOS Simulator and 10.0.2.2 (the host's loopback) on the Android emulator. A release
// build without it has no API: src/providers.tsx says so on screen.
export const DEV_API_PORT = 3000;

function devOrigin() {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') return `http://${host}:${DEV_API_PORT}`;
  return Platform.OS === 'android' ? `http://10.0.2.2:${DEV_API_PORT}` : `http://localhost:${DEV_API_PORT}`;
}

export const API_ORIGIN = (process.env.EXPO_PUBLIC_API_ORIGIN || (__DEV__ ? devOrigin() : '')).replace(/\/+$/, '');

/** Sent as X-Congress-Client, which the server counts requests by. */
export const CLIENT_ID = `mobile/${Constants.expoConfig?.version ?? '0.0.0'}`;

// Runs when the root layout imports this module, before any request.
setApiOrigin(API_ORIGIN, CLIENT_ID);
