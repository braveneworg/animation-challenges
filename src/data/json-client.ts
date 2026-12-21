import type { ParseResult } from '@/data/records';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Syncs and resets wait for each other, so one request without an answer must not block them all. */
const REQUEST_TIMEOUT_MS = 5000;

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export interface JsonClientOptions {
  timeoutMs?: number | undefined;
}

export class HttpRepositoryError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'HttpRepositoryError';
    this.status = status;
  }
}

/** JSON requests to one server. Rejects with HttpRepositoryError on a bad status or a malformed body. */
export class JsonClient {
  private readonly baseUrl: string;
  private readonly fetchFn: FetchLike;
  private readonly timeoutMs: number;

  constructor(baseUrl: string, fetchFn: FetchLike, options: JsonClientOptions = {}) {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
    this.fetchFn = fetchFn;
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  }

  async get<T>(path: string, parse: (input: unknown) => ParseResult<T>): Promise<T> {
    return this.readBody(await this.request('GET', path), `GET ${path}`, parse);
  }

  async send<T>(
    method: 'POST' | 'PUT',
    path: string,
    payload: unknown,
    parse: (input: unknown) => ParseResult<T>,
  ): Promise<T> {
    const init = { headers: JSON_HEADERS, body: JSON.stringify(payload) };
    return this.readBody(await this.request(method, path, init), `${method} ${path}`, parse);
  }

  /** Something that is already gone counts as deleted. */
  async delete(path: string): Promise<void> {
    await this.request('DELETE', path, {}, [404]);
  }

  private async request(
    method: string,
    path: string,
    init: RequestInit = {},
    acceptedStatuses: readonly number[] = [],
  ): Promise<Response> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    const response = await this.fetchFn(`${this.baseUrl}${path}`, { ...init, method, signal });
    if (!response.ok && !acceptedStatuses.includes(response.status)) {
      throw new HttpRepositoryError(`${method} ${path} failed with status ${response.status}`, response.status);
    }
    return response;
  }

  private async readBody<T>(
    response: Response,
    context: string,
    parse: (input: unknown) => ParseResult<T>,
  ): Promise<T> {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new HttpRepositoryError(`${context}: response body is not valid JSON`);
    }
    const result = parse(body);
    if (!result.success) {
      throw new HttpRepositoryError(`${context}: malformed response: ${result.issues.join('; ')}`);
    }
    return result.data;
  }
}
