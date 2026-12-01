import { ApiError } from "./errors.ts";

export const API_NAME = "MATH1";
export const API_VERSION = "1.0";

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extra,
    },
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return json(
      { success: false, api: API_NAME, apiVersion: API_VERSION, error: { code: err.code, message: err.message } },
      err.status,
      err.headers,
    );
  }
  // Never leak internals for unexpected errors.
  return json(
    { success: false, api: API_NAME, apiVersion: API_VERSION, error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } },
    500,
  );
}
