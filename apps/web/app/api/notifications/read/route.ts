import { currentUserId } from "@project/auth";
import { DomainError, readNotifications } from "@project/domain";
import { errorResponse } from "@/lib/route";
export async function POST(req: Request) {
  try {
    const user = await currentUserId();
    const body = await req.json();
    if (body?.all !== true && (typeof body?.id !== "string" || !body.id)) throw new DomainError(400, "VALIDATION_ERROR", "Select a notification.");
    await readNotifications(user, body.all === true ? undefined : body.id);
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
