import { handleUpdateCheck } from "./routes/update.ts";
import { ApiError } from "./utils/errors.ts";
import { API_NAME, API_VERSION, errorResponse, json } from "./utils/response.ts";
import type { Env } from "./types/index.ts";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const { pathname } = new URL(request.url);
      if (pathname === "/health") {
        if (request.method !== "GET") throw new ApiError(405, "METHOD_NOT_ALLOWED", "Use GET.", { Allow: "GET" });
        return json({ status: "ok", api: API_NAME, apiVersion: API_VERSION });
      }
      if (pathname === "/api/v1/update/check") {
        if (request.method !== "POST") throw new ApiError(405, "METHOD_NOT_ALLOWED", "Use POST.", { Allow: "POST" });
        return await handleUpdateCheck(request, env);
      }
      throw new ApiError(404, "NOT_FOUND", "Route not found.");
    } catch (e) {
      if (!(e instanceof ApiError)) console.error("Unhandled error:", (e as Error)?.message);
      return errorResponse(e);
    }
  },
};
