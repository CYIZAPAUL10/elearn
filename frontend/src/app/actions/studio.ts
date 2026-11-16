"use server";

import { redirect } from "next/navigation";
import { apiSend } from "@/lib/api";
import type { FormState } from "@/lib/form-state";
import type { LessonReport, Issue, PublishReport } from "@/lib/issues";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NETWORK = "We could not reach the server. Please try again.";
const TOO_MANY = "Too many attempts. Please wait a minute and try again.";

type Fail = { fields?: Record<string, string[]>; message?: string };

function field(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

// Ids end up in addresses, so only real ids are accepted.
function uuid(fd: FormData, key: string) {
  const v = field(fd, key);
  return UUID.test(v) ? v : null;
}

async function send(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) {
  try {
    return await apiSend(method, path, body);
  } catch {
    return null;
  }
}

const courseUrl = (id: string) => `/studio/courses/${id}`;

async function formFailure(res: Response, values: Record<string, string>): Promise<FormState> {
  const data = (await res.json().catch(() => ({}))) as Fail;
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 429) return { message: TOO_MANY, values };
  if (res.status === 403) return { message: "You do not have permission to do this.", values };
  if (res.status === 404) {
    return { message: "That item was not found. It may have been deleted. Reload the page.", values };
  }
  return { message: data.message ?? "Something went wrong. Please try again.", values };
}

export async function createCourseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const title = field(formData, "title");
  const values = { title };
  if (!title) return { errors: { title: ["Enter a title for the course."] }, values };

  const res = await send("POST", "/courses", { title });
  if (!res) return { message: NETWORK, values };
  if (res.status === 201) {
    const data = (await res.json()) as { course: { id: string } };
    redirect(`${courseUrl(data.course.id)}?notice=course_created`);
  }
  return formFailure(res, values);
}

export async function updateCourseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const courseId = uuid(formData, "courseId");
  if (!courseId) redirect("/studio");

  const title = field(formData, "title");
  const description = field(formData, "description");
  const learningOutcome = field(formData, "learningOutcome");
  const minutesText = field(formData, "estimatedMinutes");
  const values = { title, description, learningOutcome, estimatedMinutes: minutesText };

  const errors: Record<string, string[]> = {};
  if (!title) errors.title = ["Enter a title for the course."];
  let estimatedMinutes: number | null = null;
  if (minutesText !== "") {
    if (!/^\d{1,5}$/.test(minutesText) || Number(minutesText) < 1) {
      errors.estimatedMinutes = ["Enter a whole number of minutes, for example 45, or leave it empty."];
    } else {
      estimatedMinutes = Number(minutesText);
    }
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  const res = await send("PATCH", `/courses/${courseId}`, {
    title, description, learningOutcome, estimatedMinutes,
  });
  if (!res) return { message: NETWORK, values };
  if (res.ok) redirect(`${courseUrl(courseId)}?notice=details_saved`);
  return formFailure(res, values);
}

export async function addModuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const courseId = uuid(formData, "courseId");
  if (!courseId) redirect("/studio");
  const title = field(formData, "title");
  const values = { title };
  if (!title) return { errors: { title: ["Enter a title for the module."] }, values };

  const res = await send("POST", `/courses/${courseId}/modules`, { title });
  if (!res) return { message: NETWORK, values };
  if (res.status === 201) redirect(`${courseUrl(courseId)}?notice=module_added`);
  return formFailure(res, values);
}

export async function renameModuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const courseId = uuid(formData, "courseId");
  const moduleId = uuid(formData, "moduleId");
  if (!courseId || !moduleId) redirect("/studio");
  const title = field(formData, "title");
  const values = { title };
  if (!title) return { errors: { title: ["Enter a title for the module."] }, values };

  const res = await send("PATCH", `/courses/${courseId}/modules/${moduleId}`, { title });
  if (!res) return { message: NETWORK, values };
  if (res.ok) redirect(`${courseUrl(courseId)}?notice=module_renamed`);
  return formFailure(res, values);
}

export async function addLessonAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const courseId = uuid(formData, "courseId");
  const moduleId = uuid(formData, "moduleId");
  if (!courseId || !moduleId) redirect("/studio");
  const title = field(formData, "title");
  const values = { title };
  if (!title) return { errors: { title: ["Enter a title for the lesson."] }, values };

  const res = await send("POST", `/courses/${courseId}/modules/${moduleId}/lessons`, { title });
  if (!res) return { message: NETWORK, values };
  if (res.status === 201) redirect(`${courseUrl(courseId)}?notice=lesson_added`);
  return formFailure(res, values);
}

export async function moveAction(formData: FormData) {
  const courseId = uuid(formData, "courseId");
  const itemId = uuid(formData, "itemId");
  const kind = field(formData, "kind");
  const direction = field(formData, "direction");
  if (!courseId || !itemId || (kind !== "module" && kind !== "lesson") || (direction !== "up" && direction !== "down")) {
    redirect("/studio");
  }

  const res = await send(
    "POST",
    `/courses/${courseId}/${kind === "module" ? "modules" : "lessons"}/${itemId}/move`,
    { direction },
  );
  if (!res || !res.ok) redirect(`${courseUrl(courseId)}?notice=move_failed`);
  // The page puts focus back on the same item, so reordering by keyboard can continue.
  redirect(`${courseUrl(courseId)}?focus=${direction}:${itemId}`);
}

export async function deleteAction(formData: FormData) {
  const courseId = uuid(formData, "courseId");
  const itemId = uuid(formData, "itemId");
  const kind = field(formData, "kind");
  if (!courseId || !itemId || (kind !== "module" && kind !== "lesson")) redirect("/studio");

  const res = await send(
    "DELETE",
    `/courses/${courseId}/${kind === "module" ? "modules" : "lessons"}/${itemId}?confirm=1`,
  );
  const ok = res !== null && res.status === 204;
  redirect(`${courseUrl(courseId)}?notice=${ok ? `${kind}_deleted` : "delete_failed"}`);
}

export type PublishState = {
  status: "blocked" | "warnings" | "error";
  message: string;
  report?: PublishReport;
  at: string;
} | null;

export async function publishCourseAction(_prev: PublishState, formData: FormData): Promise<PublishState> {
  const courseId = uuid(formData, "courseId");
  if (!courseId) redirect("/studio");
  const at = String(Date.now());
  const acknowledged = formData.get("acknowledge") === "on";
  const wasShowingWarnings = field(formData, "phase") === "warnings";

  const res = await send("POST", `/courses/${courseId}/publish`, { acknowledgeWarnings: acknowledged });
  if (!res) return { status: "error", message: NETWORK, at };
  if (res.ok) redirect(`${courseUrl(courseId)}?notice=published`);

  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    courseIssues?: Issue[];
    lessons?: LessonReport[];
  };
  const report: PublishReport = { courseIssues: data.courseIssues ?? [], lessons: data.lessons ?? [] };

  if (res.status === 422) {
    return { status: "blocked", message: "Fix the problems below, then check again.", report, at };
  }
  if (res.status === 409) {
    return {
      status: "warnings",
      message:
        wasShowingWarnings && !acknowledged
          ? "Tick the box to confirm that you have read the warnings, then publish."
          : "Nothing here stops you from publishing, but please read the warnings first.",
      report,
      at,
    };
  }
  if (res.status === 429) return { status: "error", message: TOO_MANY, at };
  if (res.status === 404) {
    return { status: "error", message: "This course was not found. Reload the page.", at };
  }
  return { status: "error", message: "Something went wrong. Please try again.", at };
}

export async function archiveCourseAction(formData: FormData) {
  const courseId = uuid(formData, "courseId");
  if (!courseId) redirect("/studio");
  const res = await send("POST", `/courses/${courseId}/archive`);
  redirect(`${courseUrl(courseId)}?notice=${res && res.ok ? "archived" : "archive_failed"}`);
}

export async function enrolAction(formData: FormData) {
  const courseId = uuid(formData, "courseId");
  if (!courseId) redirect("/studio");
  const userId = uuid(formData, "userId");
  if (!userId) redirect(`${courseUrl(courseId)}?notice=enrol_none`);

  const res = await send("POST", `/courses/${courseId}/enrollments`, { userId });
  const ok = res !== null && (res.status === 201 || res.status === 200);
  redirect(`${courseUrl(courseId)}?notice=${ok ? "enrolled" : "enrol_failed"}`);
}