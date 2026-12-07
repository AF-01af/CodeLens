import { currentUserId } from "@project/auth";
import { GradeInput, saveGrade } from "@project/domain";
import { errorResponse } from "@/lib/route";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUserId();
    return Response.json(await saveGrade(user, (await params).id, GradeInput.parse(await request.json())));
  } catch (error) { return errorResponse(error); }
}
