import { sessionUserId } from "@project/auth";
import { DomainError, getAssignment, requireViewer, requireRole, RunCode } from "@project/domain";
import { errorResponse } from "../../../../../lib/route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const languageIds = { C: 50, "C++": 54, Java: 62, Python: 71, JavaScript: 63, TypeScript: 74 } as const;
const limits = new Map<string, number[]>();

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = await sessionUserId();
    if (!userId) throw new DomainError(401, "UNAUTHENTICATED", "Log in to run code.");
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin) throw new DomainError(403, "FORBIDDEN", "This request must come from CodeLens.");
    const input = RunCode.parse(await req.json());
    const viewer = await requireViewer(userId);
    requireRole(viewer, "STUDENT");
    const assignment = await getAssignment(userId, (await params).id);
    if (new Date(assignment.dueDate).getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "This assignment is closed.");
    const configured = process.env.JUDGE0_URL;
    if (!configured) return Response.json({ error: { code: "RUNNER_UNAVAILABLE", message: "Code execution is not configured. Ask your instructor to set up the sandbox." } }, { status: 503 });
    const base = new URL(configured);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) throw new Error("Invalid sandbox configuration");
    const now = Date.now();
    for (const [id, timestamps] of limits) if (timestamps.every((time) => time <= now - 60_000)) limits.delete(id);
    const recent = (limits.get(userId) ?? []).filter((time) => time > now - 60_000);
    if (recent.length >= 5 || limits.size >= 5000 && !limits.has(userId)) return Response.json({ error: { code: "RATE_LIMITED", message: "Please wait before running again." } }, { status: 429 });
    limits.set(userId, [...recent, now]);
    const endpoint = `${configured.replace(/\/$/, "")}/submissions?base64_encoded=false&wait=true`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.JUDGE0_API_KEY) headers["X-Auth-Token"] = process.env.JUDGE0_API_KEY;
    const response = await fetch(endpoint, { method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({ language_id: languageIds[input.language], source_code: input.code, stdin: input.stdin, cpu_time_limit: 2, wall_time_limit: 5, memory_limit: 128000, max_file_size: 256, enable_network: false }) });
    if (!response.ok) return Response.json({ error: { code: "RUNNER_UNAVAILABLE", message: "The code sandbox could not run your program. Try again later." } }, { status: 502 });
    const result = await response.json();
    if (!result.status || typeof result.status.description !== "string" || typeof result.status.id !== "number" || result.status.id < 3) return Response.json({ error: { code: "RUNNER_UNAVAILABLE", message: "The sandbox returned an incomplete result. Try again later." } }, { status: 502 });
    const text = (value: unknown) => typeof value === "string" ? value.slice(0, 16_000) : "";
    return Response.json({ status: text(result.status.description), stdout: text(result.stdout), stderr: text(result.stderr), compileOutput: text(result.compile_output) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error instanceof TypeError)) return Response.json({ error: { code: "RUNNER_UNAVAILABLE", message: "Could not reach the code sandbox. Try again later." } }, { status: 503 });
    return errorResponse(error);
  }
}
