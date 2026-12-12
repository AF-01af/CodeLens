import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../apps/web/app/api/submissions/[id]/hints/route";

const { getReviewHintCode, sessionUserId } = vi.hoisted(() => ({ getReviewHintCode: vi.fn(), sessionUserId: vi.fn(async (): Promise<string | null> => "reviewer") }));

vi.mock("../../packages/auth/src/index", () => ({ sessionUserId }));
vi.mock("@project/domain", async (importOriginal) => ({
  ...await importOriginal<typeof import("@project/domain")>(),
  getReviewHintCode,
}));

function requestHint(body: string) {
  return POST(new Request("http://localhost/api/submissions/submission/hints", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }), { params: Promise.resolve({ id: "submission" }) });
}

describe("hint request validation", () => {
  it("rejects signed-out requests before any lookup or provider call", async () => {
    sessionUserId.mockResolvedValueOnce(null);
    const response = await requestHint("{}");
    expect(response.status).toBe(401);
    expect(getReviewHintCode).not.toHaveBeenCalled();
  });

  it("never calls the provider for a foreign submission", async () => {
    const { DomainError } = await import("@project/domain");
    const provider = vi.fn();
    vi.stubGlobal("fetch", provider);
    getReviewHintCode.mockRejectedValueOnce(new DomainError(404, "NOT_FOUND", "Review not found"));
    expect((await requestHint("{}")).status).toBe(404);
    expect(provider).not.toHaveBeenCalled();
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("rejects invalid bodies before lookup or quota consumption", async () => {
    const fetchHint = vi.fn().mockResolvedValue(Response.json({
      candidates: [{ content: { parts: [{ text: "Check empty inputs." }] } }],
    }));
    vi.stubGlobal("fetch", fetchHint);
    vi.stubEnv("GEMINI_API_KEY", "test-placeholder");
    vi.stubEnv("CLASSROOM_AI_URL", "");
    vi.stubEnv("CLASSROOM_AI_CODE_KEY", "");
    vi.stubEnv("CLASSROOM_AI_KEY", "");
    getReviewHintCode.mockResolvedValue({ code: "example code", assignmentTitle: "Example" });

    const invalidBodies = [
      ["", "INVALID_JSON"],
      ["{", "INVALID_JSON"],
      ["null", "VALIDATION_ERROR"],
      ["[]", "VALIDATION_ERROR"],
      ['{"question":7}', "VALIDATION_ERROR"],
      ['{"mode":"question","question":" "}', "VALIDATION_ERROR"],
      ['{"mode":"solve"}', "VALIDATION_ERROR"],
      [JSON.stringify({ question: "a".repeat(501) }), "VALIDATION_ERROR"],
    ];

    for (const [body, code] of invalidBodies) {
      const response = await requestHint(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: { code, message: expect.any(String) } });
    }

    expect(getReviewHintCode).not.toHaveBeenCalled();
    expect(fetchHint).not.toHaveBeenCalled();

    const response = await requestHint("{}");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ hint: "Check empty inputs.", source: "AI-generated", excerptOnly: false });
    expect(getReviewHintCode).toHaveBeenCalledExactlyOnceWith("reviewer", "submission");
    expect(fetchHint).toHaveBeenCalledTimes(1);
  });

  it("streams a classroom answer and stops the sixth paid request for one reviewer", async () => {
    sessionUserId.mockImplementation(async () => "classroom-reviewer");
    getReviewHintCode.mockResolvedValue({ code: "const x = 0;", assignmentTitle: "Private title" });
    vi.stubEnv("CLASSROOM_AI_URL", "https://classroom.example/v1");
    vi.stubEnv("CLASSROOM_AI_CODE_KEY", "placeholder-code-key");
    const provider = vi.fn().mockImplementation(async () => new Response(
      'data: {"choices":[{"delta":{"content":"Look at the loop condition."}}]}\n\ndata: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } },
    ));
    vi.stubGlobal("fetch", provider);
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await requestHint('{"mode":"question","question":"What does const mean?"}');
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.text()).toBe("Look at the loop condition.");
    }
    const limited = await requestHint("{}");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("10");
    expect(provider).toHaveBeenCalledTimes(5);
    expect(provider.mock.calls[0][1].body).not.toContain("Private title");
  });

  it("limits the team-key path to two requests per ten seconds across reviewers", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
    getReviewHintCode.mockResolvedValue({ code: "const x = 0;" });
    vi.stubEnv("CLASSROOM_AI_URL", "https://classroom.example/v1");
    vi.stubEnv("CLASSROOM_AI_CODE_KEY", "");
    vi.stubEnv("CLASSROOM_AI_KEY", "placeholder-team-key");
    const provider = vi.fn().mockImplementation(async () => new Response(
      'data: {"choices":[{"delta":{"content":"Consider empty inputs."}}]}\n\ndata: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } },
    ));
    vi.stubGlobal("fetch", provider);
    for (const reviewer of ["team-reviewer-a", "team-reviewer-b"]) {
      sessionUserId.mockResolvedValue(reviewer);
      const response = await requestHint("{}");
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("Consider empty inputs.");
    }
    sessionUserId.mockResolvedValue("team-reviewer-c");
    expect((await requestHint("{}")).status).toBe(429);
    expect(provider).toHaveBeenCalledTimes(2);
  });
});
