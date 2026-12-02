import 'server-only';
import { NextResponse } from 'next/server';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Wrap a route handler so a thrown HttpError (or anything else) becomes {error} JSON.
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      return NextResponse.json(await fn(...args), { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status >= 500) console.error(e);
      return NextResponse.json({ error: e instanceof Error ? e.message : 'Server error' }, { status });
    }
  };
}

export function int(s: string): number {
  const n = Number(s);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid number: ${s}`);
  return n;
}
