import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { deleteAction } from "@/app/actions/studio";
import NoAccess from "@/components/studio/NoAccess";
import CenterCard from "@/components/ui/CenterCard";
import form from "@/components/ui/Form.module.css";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";
import { getStudioCourse } from "@/lib/studio";
import { isStaff } from "@/lib/studio-types";

export const metadata: Metadata = { title: "Confirm deletion | Course studio" };

type Props = {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<{ lesson?: string; module?: string }>;
};

export default async function DeletePage({ params, searchParams }: Props) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isStaff(user.roles)) return <NoAccess />;

  const { courseId } = await params;
  const { lesson, module } = await searchParams;
  if (!isUuid(courseId)) notFound();

  const result = await getStudioCourse(courseId);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    notFound();
  }
  const { modules } = result.data;

  let kind: "lesson" | "module" | null = null;
  let itemId = "";
  let name = "";
  let publishedCount = 0;
  let lessonCount = 0;

  if (lesson && isUuid(lesson)) {
    const found = modules.flatMap((m) => m.lessons).find((l) => l.id === lesson);
    if (found) {
      kind = "lesson";
      itemId = found.id;
      name = found.title;
      publishedCount = found.publishedAt ? 1 : 0;
    }
  } else if (module && isUuid(module)) {
    const found = modules.find((m) => m.id === module);
    if (found) {
      kind = "module";
      itemId = found.id;
      name = found.title;
      lessonCount = found.lessons.length;
      publishedCount = found.lessons.filter((l) => l.publishedAt).length;
    }
  }
  if (!kind) notFound();

  return (
    <CenterCard icon={Trash2} title={`Delete the ${kind} \u201c${name}\u201d?`}>
      {kind === "module" ? (
        <p>
          This module has {lessonCount} lesson{lessonCount === 1 ? "" : "s"}. Deleting the module
          deletes all of them.
        </p>
      ) : null}
      {publishedCount > 0 ? (
        <p>
          <strong>
            {publishedCount === 1 ? "A published lesson is" : `${publishedCount} published lessons are`}{" "}
            included.
          </strong>{" "}
          Learners will no longer see {publishedCount === 1 ? "it" : "them"}, and the progress they
          made {publishedCount === 1 ? "in it" : "in them"} will no longer count.
        </p>
      ) : (
        <p>Nothing here has been published, so no learner is affected.</p>
      )}

      <form action={deleteAction} className={form.actions}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="courseId" value={courseId} />
        <input type="hidden" name="itemId" value={itemId} />
        <button type="submit" className={`${form.secondaryButton} ${form.danger}`}>
          Delete {kind}
        </button>
        <Link className={form.secondaryButton} href={`/studio/courses/${courseId}`} prefetch={false}>
          Cancel and go back to the course
        </Link>
      </form>
    </CenterCard>
  );
}
