export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// Calls our own API. The login cookie is sent by the browser.
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  if (!response.ok) throw new ApiError(errorMessage(text), response.status);
  return JSON.parse(text) as T;
}

// Our errors are JSON: { error: { code, message } }. Anything else is shown as it is.
export function errorMessage(text: string): string {
  try {
    return JSON.parse(text).error.message;
  } catch {
    return text || "Something went wrong.";
  }
}
