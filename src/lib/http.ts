export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly body: string,
  ) {
    super(`Request to ${url} failed with status ${status}: ${body}`);
  }
}

export async function request(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new HttpError(response.status, url, await response.text());
  }
  return response;
}

export async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
  const response = await request(url, init);
  return (await response.json()) as T;
}
