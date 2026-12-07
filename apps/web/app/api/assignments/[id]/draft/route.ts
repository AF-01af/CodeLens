import { currentUserId } from "@project/auth";
import { SaveDraft, saveSubmissionDraft } from "@project/domain";
import { errorResponse } from "@/lib/route";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  try {
    const user = await currentUserId();
    return Response.json(await saveSubmissionDraft(user, (await params).id, SaveDraft.parse(await request.json())));
  } catch (error) { return errorResponse(error, "save submission draft", startedAt); }
}
