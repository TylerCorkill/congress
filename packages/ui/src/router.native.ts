// Native: LinkButton and Pagination navigate through @congress/core's Navigator
// (useNavigator(), set up by the app: apps/mobile/src/navigation.tsx), whose push takes
// these options. Same type as the web's router.ts, without React Aria's RouterConfig.
export type NavigateOptions = { scroll?: boolean };
