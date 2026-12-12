import { toApiError } from "@project/domain";
import { log } from "@project/log";
import { AuthenticationError } from "@project/auth";

export function errorResponse(err: unknown, action?: string, startedAt?: number): Response {
  const mapped = toApiError(err);
  if (mapped) {
    if (action) log.warn({ requestId: crypto.randomUUID(), action, durationMs: Date.now() - (startedAt ?? Date.now()), outcome: mapped.body.error.code }, "request failed");
    return Response.json(mapped.body, { status: mapped.status });
  }
  if (err instanceof AuthenticationError) return Response.json(
    { error: { code: "UNAUTHENTICATED", message: err.message } }, { status: 401 },
  );
  const requestId = crypto.randomUUID();
  log.error({ requestId, action, durationMs: startedAt === undefined ? undefined : Date.now() - startedAt }, "unexpected route failure");
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Reference " + requestId } },
    { status: 500 },
  );
}
