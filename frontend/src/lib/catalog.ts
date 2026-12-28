import type { PublicCourse } from "./public-courses";

export const SORTS = { newest: "Newest first", title: "Title, A to Z", shortest: "Shortest first" } as const;
export type Sort = keyof typeof SORTS;

export const parseSort = (value: string | undefined): Sort =>
  value && Object.hasOwn(SORTS, value) ? (value as Sort) : "newest";

// Accents are ignored, so "francais" finds "Français".
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Card = Pick<PublicCourse, "title" | "description" | "estimatedMinutes">;

/** Every word must appear in the title or the description. The API already sends the newest first. */
export function findCourses<T extends Card>(courses: T[], query: string, sort: Sort): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = courses.filter((c) => {
    const text = plain(`${c.title} ${c.description}`);
    return words.every((w) => text.includes(w));
  });
  if (sort === "title") return found.sort((a, b) => a.title.localeCompare(b.title, "en"));
  if (sort === "shortest") {
    // Courses without a time go last: nobody can tell how long they are.
    return found.sort((a, b) => (a.estimatedMinutes ?? Infinity) - (b.estimatedMinutes ?? Infinity) || 0);
  }
  return found;
}
