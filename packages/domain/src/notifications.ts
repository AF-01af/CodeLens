import { prisma } from "@project/db";
import { notFound } from "./errors";

export async function getNotifications(userId: string) {
  const where = { userId, assignment: { OR: [{ professorId: userId }, { course: { enrollments: { some: { studentId: userId } } } }] } };
  const [rows, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 30,
      select: { id: true, assignmentId: true, assignment: { select: { title: true } }, message: true, readAt: true } }),
    prisma.notification.count({ where: { ...where, readAt: null } }),
  ]);
  return { unread, rows: rows.map(n => ({ id: n.id, title: n.assignment.title, message: n.message, assignmentId: n.assignmentId, read: !!n.readAt })) };
}
export async function readNotifications(userId: string, id?: string) {
  if (id && !await prisma.notification.findFirst({ where: { id, userId }, select: { id: true } })) throw notFound("Notification");
  await prisma.notification.updateMany({ where: { userId, id, readAt: null }, data: { readAt: new Date() } });
}
