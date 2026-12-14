import type { Metadata } from "next";
import { BookOpen } from "lucide-react";
import PublicCourseCard from "@/components/learner/PublicCourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import EmptyState from "@/components/ui/EmptyState";
import { getAllCourses } from "@/lib/public-courses";
export const metadata: Metadata = { title: "Courses" };
export default async function CatalogPage() {
  const courses = await getAllCourses();
  return (
    <div className="page-wide">
      <h1>Courses</h1>
      <p>Every course that is open now. Open one to read about it and enrol.</p>
      {courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses yet">
          There are no published courses at the moment. Please check again soon.
        </EmptyState>
      ) : (
        <section aria-labelledby="course-list-heading">
          <h2 id="course-list-heading" className="visually-hidden">
            Course list
          </h2>
          <ul className={grid.grid}>
            {courses.map((c) => (
              <PublicCourseCard key={c.id} course={c} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}