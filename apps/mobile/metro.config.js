// Metro for the monorepo. Expo's defaults already know npm workspaces; this pins down
// what matters here instead of relying on the guesswork:
//
// - watchFolders: the root node_modules (hoisted dependencies) and packages/* (workspace
//   packages ship TypeScript source, compiled by Metro like the app's own code). Not the
//   repo root and not apps/web: its .next/ (build output, the proxy's disk cache) changes
//   constantly and the app never imports it.
// - nodeModulesPaths: the app's node_modules first, then the root's.
// - Package "exports" (on by default since React Native 0.79) resolve the subpaths
//   @congress/core/*, @congress/api/* and @congress/ui/tokens, with the react-native
//   condition first; platform extensions (.ios.tsx, .android.tsx, .native.tsx) apply to
//   workspace packages as to the app.
// - Exactly one React: react, react-native, react-redux and Redux Toolkit resolve from
//   this app, whichever file imports them (a workspace package, a dependency), so a stray
//   nested copy can never give a second React, renderer or store context. npm hoists one
//   copy of each today (`npm ls react`); this keeps it so if a version ever drifts.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [path.join(workspaceRoot, 'node_modules'), path.join(workspaceRoot, 'packages')];
config.resolver.nodeModulesPaths = [path.join(projectRoot, 'node_modules'), path.join(workspaceRoot, 'node_modules')];
config.resolver.unstable_enablePackageExports = true;
config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  // Storybook's static build and other packages' local installs never belong in the bundle.
  /[\\/]packages[\\/][^\\/]+[\\/](storybook-static|\.turbo)[\\/].*/,
];

const SINGLETONS = new Set(['react', 'react-native', 'react-redux', '@reduxjs/toolkit']);
const packageOf = (name) => (name.startsWith('@') ? name.split('/').slice(0, 2).join('/') : name.split('/')[0]);
const appOrigin = path.join(projectRoot, 'package.json');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (SINGLETONS.has(packageOf(moduleName)) && context.originModulePath !== appOrigin) {
    return context.resolveRequest({ ...context, originModulePath: appOrigin }, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
