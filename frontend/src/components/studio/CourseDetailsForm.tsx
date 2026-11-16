"use client";

import { useActionState, useEffect, useRef } from "react";
import { updateCourseAction } from "@/app/actions/studio";
import ErrorSummary from "@/components/ui/ErrorSummary";
import FormField from "@/components/ui/FormField";
import SubmitButton from "@/components/ui/SubmitButton";
import TextAreaField from "@/components/ui/TextAreaField";
import type { StudioCourse } from "@/lib/studio-types";

export default function CourseDetailsForm({ course }: { course: StudioCourse }) {
  const [state, formAction, pending] = useActionState(updateCourseAction, null);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state?.errors || state?.message) summaryRef.current?.focus();
  }, [state]);

  const v = state?.values;
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="courseId" value={course.id} />
      <ErrorSummary
        ref={summaryRef}
        errors={state?.errors}
        message={state?.message}
        fieldIds={{
          title: "course-title",
          description: "course-description",
          learningOutcome: "course-outcome",
          estimatedMinutes: "course-minutes",
        }}
      />
      <FormField
        id="course-title"
        name="title"
        label="Course title"
        autoComplete="off"
        required
        defaultValue={v?.title ?? course.title}
        error={state?.errors?.title?.[0]}
      />
      <TextAreaField
        id="course-description"
        name="description"
        label="Short description"
        hint="Learners see this on their dashboard."
        defaultValue={v?.description ?? course.description}
        error={state?.errors?.description?.[0]}
      />
      <TextAreaField
        id="course-outcome"
        name="learningOutcome"
        label="Learning outcome"
        hint="What will learners be able to do after the course? You need this before you can publish."
        defaultValue={v?.learningOutcome ?? course.learningOutcome}
        error={state?.errors?.learningOutcome?.[0]}
      />
      <FormField
        id="course-minutes"
        name="estimatedMinutes"
        label="Estimated time in minutes"
        hint="Optional. A whole number, for example 45."
        inputMode="numeric"
        autoComplete="off"
        defaultValue={v?.estimatedMinutes ?? (course.estimatedMinutes ? String(course.estimatedMinutes) : "")}
        error={state?.errors?.estimatedMinutes?.[0]}
      />
      <SubmitButton pending={pending}>Save course details</SubmitButton>
    </form>
  );
}