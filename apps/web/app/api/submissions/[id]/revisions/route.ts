import { currentUserId } from "@project/auth";
import { ReviseSubmission, listRevisions, reviseSubmission } from "@project/domain";
import { errorResponse } from "@/lib/route";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: Context) {
  try { return Response.json(await listRevisions(await currentUserId(), (await params).id)); }
  catch (error) { return errorResponse(error); }
}
export async function POST(request: Request, { params }: Context) {
  try { return Response.json(await reviseSubmission(await currentUserId(), (await params).id, ReviseSubmission.parse(await request.json())), { status: 201 }); }
  catch (error) { return errorResponse(error); }
}
