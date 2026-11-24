import type { ConfigFile } from '@rtk-query/codegen-openapi';

// RTK Query codegen for api.congress.gov. Run `npm run codegen` after
// `npm run spec:update` or after editing openapi/patch.mjs.
const config: ConfigFile = {
  schemaFile: './openapi/congress.patched.json',
  apiFile: './store/emptyApi.ts',
  apiImport: 'emptyApi',
  outputFile: './store/congressApi.generated.ts',
  exportName: 'congressApi',
  hooks: { queries: true, lazyQueries: true, mutations: false },
  tag: true,
};

export default config;
