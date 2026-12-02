// Links in this library (LinkButton, Pagination) navigate through React Aria's
// RouterProvider, which the app sets up with its router (apps/web/app/providers.tsx).
// routerOptions is what that router's navigate accepts; Next's router.push takes { scroll }.
export type NavigateOptions = { scroll?: boolean };

declare module 'react-aria-components' {
  interface RouterConfig {
    routerOptions: NavigateOptions;
  }
}
