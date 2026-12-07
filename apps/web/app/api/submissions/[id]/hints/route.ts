import { sessionUserId } from "@project/auth";
import { DomainError, getReviewHintCode, RequestReviewHint } from "@project/domain";
import { AssistantError, requestReviewAssistance } from "@project/services";
import { errorResponse } from "../../../../../lib/route";

import { log } from "@project/log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Local process limits supplement the provider's shared team quota.
const requests = new Map<string, { count: number; resetAt: number }>();
let teamRequests: number[] = [];
function reserveRequest(userId: string) {
  const now = Date.now();
  for (const [key, value] of requests) if (value.resetAt <= now) requests.delete(key);
  const entry = requests.get(userId);
  teamRequests = teamRequests.filter((time) => time > now - 10_000);
  const teamLimit = process.env.CLASSROOM_AI_CODE_KEY?.trim() ? 10 : 2;
  if ((entry?.count ?? 0) >= 5 || teamRequests.length >= teamLimit) {
    throw new AssistantError(429, "TOO_MANY_REQUESTS", "Please wait before asking again. Each reviewer can make five requests per minute.");
  }
  if (!entry && requests.size >= 5000) throw new AssistantError(429, "TOO_MANY_REQUESTS", "The assistant is busy. Try again in a minute.");
  requests.set(userId, { count: (entry?.count ?? 0) + 1, resetAt: entry?.resetAt ?? now + 60_000 });
  teamRequests.push(now);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  try {
    const userId = await sessionUserId();
    if (!userId) throw new DomainError(401, "UNAUTHENTICATED", "Log in to use the review assistant.");
    // Browser requests must originate from this application.
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) throw new DomainError(403, "FORBIDDEN", "This request must come from CodeLens.");
    const input = RequestReviewHint.parse(await request.json());
    const { id } = await params;
    const { code } = await getReviewHintCode(userId, id);
    reserveRequest(userId);
    const result = await requestReviewAssistance({ code, ...input }, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]));
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    if (result.stream) return new Response(result.stream, { headers: {
      ...headers, "Content-Type": "text/plain; charset=utf-8", "X-AI-Source": "AI-generated", "X-Code-Excerpt": String(result.excerptOnly),
    } });
    return Response.json({ hint: result.hint, source: "AI-generated", excerptOnly: result.excerptOnly }, { headers });
  } catch (error) {
    log.warn({ action: "review assistance", requestId: crypto.randomUUID(), durationMs: Date.now()-startedAt, outcome: error instanceof AssistantError ? error.code : "request failed" }, "assistant request failed");
    if (error instanceof AssistantError) return Response.json({ error: { code: error.code, message: error.message } }, {
      status: error.status, headers: { "Cache-Control": "no-store", ...(error.status === 429 ? { "Retry-After": "10" } : {}) },
    });
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return Response.json({ error: { code: "AI_TIMEOUT", message: "The assistant took too long. Try again." } }, { status: 504 });
    }
    // Provider/network errors never include their request body, URL or credentials in logs.
    if (error instanceof TypeError) return Response.json({ error: { code: "AI_UNAVAILABLE", message: "Could not reach the assistant. Try again later." } }, { status: 503 });
    return errorResponse(error);
  }
}
