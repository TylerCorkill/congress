// @congress/core/store: the Redux store both apps run (generated congress.gov endpoints,
// the hand-written Senate endpoints, config), and its typed hooks. Requests go to the
// origin set with setApiOrigin() from @congress/api/base ('' on the web: same origin).
export { makeStore, type AppStore, type AppDispatch, type RootState } from './store';
export { default as configReducer, fetchedAt, rateLimited, pageChanged, loadFailed, type ConfigState } from './configSlice';
export { senateApi, useGetSenateVoteQuery, useGetSenateVoteListQuery } from './senateApi';
export { useAppDispatch, useAppSelector, useAppStore, useDemoKey, useFetchedAt, useLastFetched, useRateLimit } from './hooks';
