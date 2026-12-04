import { toApiError } from "@project/domain";
import { log } from "@project/log";
import { AuthenticationError } from "@project/auth";

export function errorResponse(err: unknown): Response {
  const mapped = toApiError(err);
  if (mapped) return Response.json(mapped.body, { status: mapped.status });
  if (err instanceof AuthenticationError) return Response.json(
    { error: { code: "UNAUTHENTICATED", message: err.message } }, { status: 401 },
  );
  log.error({ err: String(err) }, "unhandled route error");
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong" } },
    { status: 500 },
  );
}
