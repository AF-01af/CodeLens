import { currentUserId } from "@project/auth";
import { removeCourseStudent } from "@project/domain";
import { errorResponse } from "@/lib/route";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string; studentId: string }> }) {
  try {
    const { id, studentId } = await params;
    await removeCourseStudent(await currentUserId(), id, studentId);
    return new Response(null, { status: 204 });
  } catch (error) { return errorResponse(error); }
}
