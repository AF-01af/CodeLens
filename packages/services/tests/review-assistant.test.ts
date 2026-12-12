import { afterEach, describe, expect, it, vi } from "vitest";
import { classroomTextStream, requestReviewAssistance } from "../src/review-assistant";

const input = { code: "const count = 0;", question: "What is const?", mode: "question" as const };
function configure() {
  vi.stubEnv("CLASSROOM_AI_URL", "https://classroom.example/v1");
  vi.stubEnv("CLASSROOM_AI_CODE_KEY", "placeholder-code-key");
}
function upstream(text: string) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({ start(c) {
    // Split every character to exercise arbitrary SSE network chunk boundaries.
    for (const ch of text) c.enqueue(encoder.encode(ch));
    c.close();
  } });
}
const event = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\r\n\r\n`;

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("review assistant adapter", () => {
  it("sends the code key to the code station and isolates untrusted code from instructions", async () => {
    configure();
    const fetch = vi.fn().mockResolvedValue(new Response(upstream(event("Check the boundary.") + "data: [DONE]\n\n"), { headers: { "content-type": "text/event-stream" } }));
    vi.stubGlobal("fetch", fetch);
    const result = await requestReviewAssistance({ ...input, code: "x".repeat(25000) }, AbortSignal.timeout(1000));
    expect(await new Response(result.stream).text()).toBe("Check the boundary.");
    expect(result.excerptOnly).toBe(true);
    const [url, options] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://classroom.example/v1/chat/completions");
    expect(options.headers.Authorization).toBe("Bearer placeholder-code-key");
    const payload = JSON.parse(options.body);
    expect(payload).toMatchObject({ model: "code", stream: true, max_tokens: 500 });
    expect(payload.messages[0].role).toBe("system");
    expect(payload.messages[0].content).toContain("Never supply a corrected implementation");
    const data = JSON.parse(payload.messages[1].content);
    expect(data.code).not.toContain("x".repeat(24001));
    expect(data).not.toHaveProperty("studentId");
  });

  it("fails closed when classroom configuration is incomplete rather than silently switching providers", async () => {
    vi.stubEnv("CLASSROOM_AI_URL", "https://classroom.example/v1");
    vi.stubEnv("CLASSROOM_AI_CODE_KEY", "");
    vi.stubEnv("CLASSROOM_AI_KEY", "");
    vi.stubGlobal("fetch", vi.fn());
    await expect(requestReviewAssistance(input, AbortSignal.timeout(1000))).rejects.toMatchObject({ code: "AI_CONFIGURATION" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the generate station with a team key when no code key is available", async () => {
    configure();
    vi.stubEnv("CLASSROOM_AI_CODE_KEY", "");
    vi.stubEnv("CLASSROOM_AI_KEY", "placeholder-team-key");
    const provider = vi.fn().mockResolvedValue(new Response(upstream(event("Const prevents reassignment.") + "data: [DONE]\n\n"), { headers: { "content-type": "text/event-stream" } }));
    vi.stubGlobal("fetch", provider);
    const result = await requestReviewAssistance(input, AbortSignal.timeout(1000));
    expect(await new Response(result.stream).text()).toBe("Const prevents reassignment.");
    const [, options] = provider.mock.calls[0];
    expect(options.headers.Authorization).toBe("Bearer placeholder-team-key");
    expect(JSON.parse(options.body)).toMatchObject({ model: "generate", stream: true });
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it.each([[401, "AI_CONFIGURATION"], [402, "AI_BUDGET_EXHAUSTED"], [403, "AI_CONFIGURATION"], [429, "AI_RATE_LIMIT"], [502, "AI_UNAVAILABLE"]])("sanitizes provider status %s", async (status, code) => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider details", { status: Number(status) })));
    await expect(requestReviewAssistance(input, AbortSignal.timeout(1000))).rejects.toMatchObject({ code });
  });

  it("rejects insecure URLs before transmitting credentials", async () => {
    configure(); vi.stubEnv("CLASSROOM_AI_URL", "http://classroom.example/v1");
    vi.stubGlobal("fetch", vi.fn());
    await expect(requestReviewAssistance(input, AbortSignal.timeout(1000))).rejects.toMatchObject({ code: "AI_CONFIGURATION" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not treat a truncated or error stream as a completed answer", async () => {
    await expect(new Response(classroomTextStream(upstream(event("Partial answer")))).text()).rejects.toThrow("interrupted");
    await expect(new Response(classroomTextStream(upstream('data: {"error":{"message":"private"}}\n\n'))).text()).rejects.toThrow("interrupted");
  });
});
