/** An error with the HTTP status to respond with. retryAfter (an upstream 429's, or a rate limit's) goes out as Retry-After. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter = '',
  ) {
    super(message);
  }
}
