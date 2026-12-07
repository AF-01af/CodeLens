import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../apps/web/app/api/assignments/[id]/run/route";
const mocks = vi.hoisted(() => ({ session: vi.fn(), getAssignment: vi.fn(), viewer: vi.fn() }));
vi.mock("../../packages/auth/src/index", () => ({ sessionUserId: mocks.session, AuthenticationError: class extends Error {} }));
vi.mock("@project/domain", async (original) => ({ ...await original<typeof import("@project/domain")>(), getAssignment: mocks.getAssignment, requireViewer: mocks.viewer }));
const request = (body: unknown) => POST(new Request("http://localhost/api/assignments/a/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: "a" }) });
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("sandbox code execution", () => {
  it("rejects unsigned users before requesting execution", async () => {
    mocks.session.mockResolvedValue(null);
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect((await request({ language: "Python", code: "print(1)" })).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("sends only the selected source to the configured sandbox with execution limits", async () => {
    mocks.session.mockResolvedValue("student-a"); mocks.viewer.mockResolvedValue({ id: "student-a", role: "STUDENT" });
    mocks.getAssignment.mockResolvedValue({ dueDate: new Date(Date.now() + 60000).toISOString() });
    vi.stubEnv("JUDGE0_URL", "https://sandbox.example");
    const fetch = vi.fn().mockResolvedValue(Response.json({ status: { id: 3, description: "Accepted" }, stdout: "hello\n", stderr: "" }));
    vi.stubGlobal("fetch", fetch);
    const res = await request({ language: "Python", code: "print('hello')", stdin: "" });
    expect(await res.json()).toMatchObject({ status: "Accepted", stdout: "hello\n" });
    const sent = JSON.parse(fetch.mock.calls[0][1].body);
    expect(sent).toMatchObject({ language_id: 71, cpu_time_limit: 2, enable_network: false });
    expect(sent.source_code).toBe("print('hello')");
  });
  it("refuses execution when the assignment is closed", async () => {
    mocks.session.mockResolvedValue("student-a"); mocks.viewer.mockResolvedValue({ id: "student-a", role: "STUDENT" });
    mocks.getAssignment.mockResolvedValue({ dueDate: new Date(Date.now() - 1000).toISOString() });
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect((await request({ language: "C", code: "int main(){}" })).status).toBe(409);
    expect(fetch).not.toHaveBeenCalled();
  });
});
