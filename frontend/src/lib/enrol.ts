export type EnrolCounts = {
  enrolled: number;
  reactivated: number;
  alreadyEnrolled: number;
  notMembers: number;
};

const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

// One plain sentence per outcome, so the announcement says exactly what happened.
export function summariseEnrolment(c: EnrolCounts): string {
  const parts: string[] = [];
  if (c.enrolled > 0) parts.push(`Enrolled ${people(c.enrolled)}.`);
  if (c.reactivated > 0) parts.push(`${people(c.reactivated)} enrolled again, with their earlier progress.`);
  if (c.alreadyEnrolled > 0) parts.push(`${people(c.alreadyEnrolled)} already enrolled.`);
  if (c.notMembers > 0) parts.push(`${people(c.notMembers)} could not be enrolled because they are not members of your organisation.`);
  return parts.length > 0 ? parts.join(" ") : "Nobody was enrolled.";
}