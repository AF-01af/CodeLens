import { currentUserId } from "@project/auth";
import { releaseReview, getReview, PatchReview, updateReview } from "@project/domain";
import { errorResponse } from "@/lib/route";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return Response.json(await getReview(await currentUserId(), id));
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  try {
    const userId = await currentUserId();
    const { id } = await params;
    const input = PatchReview.parse(await req.json());
    return Response.json(await updateReview(userId, id, input));
  } catch (err) {
    return errorResponse(err, "review write", startedAt);
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  try {
    const user = await currentUserId();
    const { revision } = await req.json();
    if (!Number.isInteger(revision) || revision < 0) return Response.json({ error: { code: "INVALID_REVISION", message: "Reload the draft." } }, { status: 400 });
    await releaseReview(user, (await params).id, revision);
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error, "review write", startedAt); }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUserId();
    const { revision, reviewerId } = await req.json();
    if (!Number.isInteger(revision) || revision < 0 || typeof reviewerId !== "string" || !reviewerId)
      return Response.json({ error: { code: "VALIDATION_ERROR", message: "Choose a replacement reviewer." } }, { status: 400 });
    await releaseReview(user, (await params).id, revision, reviewerId);
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error, "reassign review"); }
}
