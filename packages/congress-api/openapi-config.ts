import type { ConfigFile } from '@rtk-query/codegen-openapi';

// RTK Query codegen for api.congress.gov. Run `npm run codegen` (repo root) after
// `npm run spec:update` or after editing openapi/patch.mjs.
const config: ConfigFile = {
  schemaFile: './openapi/congress.patched.json',
  apiFile: './src/emptyApi.ts',
  apiImport: 'emptyApi',
  outputFile: './src/congressApi.generated.ts',
  exportName: 'congressApi',
  hooks: { queries: true, lazyQueries: true, mutations: false },
  tag: true,
};

export default config;
