import { currentUserId } from "@project/auth";
import { markFeedbackRead } from "@project/domain";
import { errorResponse } from "@/lib/route";
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await markFeedbackRead(await currentUserId(), (await params).id);
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error); }
}
