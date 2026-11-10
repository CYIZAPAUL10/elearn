import { z } from "zod";
import { db } from "../../lib/db";
import type { AuthUser } from "../auth/auth.plugin";

export const NOT_FOUND = { error: "not_found", message: "That item was not found." };

export function parseId(value: unknown): string | null {
  const r = z.uuid().safeParse(value);
  return r.success ? r.data : null;
}

// Editing rights: the course's creator, or any admin of the NGO. Everyone else
// gets "not found", the same answer as for a course that does not exist.
export async function findManageableCourse(user: AuthUser, courseId: unknown) {
  const id = parseId(courseId);
  if (!id || !user.organizationId) return null;
  const course = await db.course.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!course) return null;
  return user.roles.includes("admin") || course.createdBy === user.id ? course : null;
}

export async function findModule(courseId: string, moduleId: unknown) {
  const id = parseId(moduleId);
  if (!id) return null;
  return db.module.findFirst({ where: { id, courseId, deletedAt: null } });
}

export async function findLesson(courseId: string, lessonId: unknown) {
  const id = parseId(lessonId);
  if (!id) return null;
  return db.lesson.findFirst({
    where: { id, deletedAt: null, module: { courseId, deletedAt: null } },
    include: { module: true },
  });
}