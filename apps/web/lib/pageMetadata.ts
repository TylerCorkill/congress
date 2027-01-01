import type { Metadata } from 'next';
import { NOT_FOUND_NAME, pageTitle } from '@congress/core/pageTitles';

// A page's tab title from its parsed route; `null` is a route that doesn't exist.
export const titled = <T>(route: T | null, name: (r: T) => string): Metadata => ({ title: pageTitle(route === null ? NOT_FOUND_NAME : name(route)) });
