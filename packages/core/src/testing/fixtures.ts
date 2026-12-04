// Recorded upstream responses (fixtures/upstream, see fixtures/paths.txt) as test inputs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../fixtures/upstream/', import.meta.url));

/** A recorded congress.gov response, by its file path under fixtures/upstream/congress (without .json). */
export function congressFixture<T = Record<string, unknown>>(path: string): T {
  return JSON.parse(readFileSync(`${ROOT}congress/${path}.json`, 'utf8')) as T;
}

/** A recorded senate.gov file, by its path under fixtures/upstream/senate. */
export function senateFixture(path: string): string {
  return readFileSync(`${ROOT}senate/${path}`, 'utf8');
}
