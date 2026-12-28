import type { Metadata } from "next";
import { BookOpen, Search } from "lucide-react";
import Link from "next/link";
import PublicCourseCard from "@/components/learner/PublicCourseCard";
import grid from "@/components/ui/CardGrid.module.css";
import EmptyState from "@/components/ui/EmptyState";
import form from "@/components/ui/Form.module.css";
import { SORTS, findCourses, parseSort } from "@/lib/catalog";
import { getAllCourses } from "@/lib/public-courses";
import styles from "./catalog.module.css";

export const metadata: Metadata = { title: "Courses" };

type Props = { searchParams: Promise<{ q?: string | string[]; sort?: string | string[] }> };
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function CatalogPage({ searchParams }: Props) {
  const params = await searchParams;
  const query = (one(params.q) ?? "").trim().slice(0, 100);
  const sort = parseSort(one(params.sort));
  const all = await getAllCourses();
  const courses = findCourses(all, query, sort);
  const count = `${courses.length} ${courses.length === 1 ? "course" : "courses"}`;
  return (
    <div className="page-wide">
      <h1 className={styles.title}>Courses</h1>
      <p className={styles.lead}>Every course that is open now. Open one to read about it and enrol.</p>
      {all.length === 0 ? (
        <EmptyState icon={BookOpen} title="No courses yet">
          There are no published courses at the moment. Please check again soon.
        </EmptyState>
      ) : (
        <>
          <form className={styles.filters} role="search" aria-label="Courses" action="/catalog">
            <div className={styles.query}>
              <label className={form.label} htmlFor="course-search">
                Search by title or topic
              </label>
              <input id="course-search" className={form.input} type="search" name="q" defaultValue={query} maxLength={100} />
            </div>
            <div className={styles.sort}>
              <label className={form.label} htmlFor="course-sort">
                Sort by
              </label>
              <select id="course-sort" className={form.input} name="sort" defaultValue={sort}>
                {Object.entries(SORTS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <button className={form.button} type="submit">
              Show courses
            </button>
          </form>
          <section aria-labelledby="course-list-heading">
            <h2 id="course-list-heading" className="visually-hidden">
              Course list
            </h2>
            <p className={styles.count}>
              {query ? `${count} found for "${query}". ` : `Showing ${count}.`}
              {query ? <Link href="/catalog">Clear search</Link> : null}
            </p>
            {courses.length === 0 ? (
              <EmptyState icon={Search} title="No course matches your search">
                Try a shorter word, or clear the search to see every course.
              </EmptyState>
            ) : (
              <ul className={grid.grid}>
                {courses.map((c) => (
                  <PublicCourseCard key={c.id} course={c} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
