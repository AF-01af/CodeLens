import { currentUserId } from "@project/auth";
import { assignPeerReviews } from "@project/domain";
import { errorResponse } from "@/lib/route";
export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { return Response.json(await assignPeerReviews(await currentUserId(), (await params).id)); }
  catch (error) { return errorResponse(error); }
}
