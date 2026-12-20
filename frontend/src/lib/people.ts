export type Role = "learner" | "instructor" | "admin";

export type Member = {
  id: string;
  displayName: string;
  email: string | null;
  username: string | null;
  status: string;
  roles: string[];
};

export const ROLE_ORDER: Role[] = ["learner", "instructor", "admin"];

export const ROLE_LABEL: Record<Role, string> = {
  learner: "Learner",
  instructor: "Instructor",
  admin: "Admin",
};

export const ROLE_HELP: Record<Role, string> = {
  learner: "Takes courses and earns certificates.",
  instructor: "Creates and edits courses, and sees the reports for their own courses.",
  admin: "Manages people, enrolments, reports and exports for the whole organisation.",
};

// Keeps only valid roles, once each, in a fixed order.
export function cleanRoles(values: string[]): Role[] {
  return ROLE_ORDER.filter((r) => values.includes(r));
}

export function roleList(roles: string[]): string {
  const clean = cleanRoles(roles);
  return clean.length === 0 ? "No roles" : clean.map((r) => ROLE_LABEL[r]).join(", ");
}

// Keeps the people whose name, email address or username contains the search words (ignoring capitals).
export function filterPeople<T extends { displayName: string; email: string | null; username: string | null }>(
  people: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (q === "") return people;
  return people.filter((p) =>
    [p.displayName, p.email ?? "", p.username ?? ""].some((v) => v.toLowerCase().includes(q)),
  );
}
export function accountStatusLabel(status: string): string {
  return status === "disabled" ? "Disabled" : "Active";
}