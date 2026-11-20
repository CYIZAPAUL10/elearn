import "dotenv/config";
import type { Role } from "@prisma/client";
import { env } from "../src/config/env";
import { db } from "../src/lib/db";
import { checkPasswordPolicy, hashPassword } from "../src/modules/auth/password";
import { hashToken } from "../src/modules/auth/session.service";

const ACCOUNTS: { email: string; name: string; roles: Role[]; inNgo: boolean }[] = [
  { email: "e2e-admin@example.test", name: "E2E Admin", roles: ["admin", "instructor"], inNgo: true },
  { email: "e2e-instructor@example.test", name: "E2E Instructor", roles: ["instructor"], inNgo: true },
  { email: "e2e-instructor2@example.test", name: "E2E Instructor Two", roles: ["instructor"], inNgo: true },
  { email: "e2e-learner@example.test", name: "E2E Learner", roles: ["learner"], inNgo: true },
  { email: "e2e-newcomer@example.test", name: "E2E Newcomer", roles: ["learner"], inNgo: false },
];
const emails = ACCOUNTS.map((a) => a.email);

async function purge() {
  const removed = await db.user.deleteMany({ where: { email: { in: emails } } });
  await db.loginThrottle.deleteMany({ where: { identifier: { in: emails.map(hashToken) } } });
  console.log(`Removed ${removed.count} test accounts.`);
}

async function seed() {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to create test accounts when NODE_ENV is production.");
  }
  if (process.env.ALLOW_E2E_SEED !== "1") {
    throw new Error("Set ALLOW_E2E_SEED=1 to confirm this is a development database.");
  }
  const password = process.env.E2E_PASSWORD ?? "";
  const problem = checkPasswordPolicy(password);
  if (problem) throw new Error(`E2E_PASSWORD: ${problem}`);

  const passwordHash = await hashPassword(password);
  const org =
    (await db.organization.findFirst({ orderBy: { createdAt: "asc" } })) ??
    (await db.organization.create({ data: { name: "Test NGO" } }));

  for (const a of ACCOUNTS) {
    const data = {
      displayName: a.name,
      passwordHash,
      status: "active",
      emailVerifiedAt: new Date(),
      organizationId: a.inNgo ? org.id : null,
    };
    const existing = await db.user.findUnique({ where: { email: a.email } });
    const user = existing
      ? await db.user.update({ where: { id: existing.id }, data })
      : await db.user.create({
          data: {
            ...data,
            email: a.email,
            identities: { create: { provider: "password", providerSubject: a.email } },
          },
        });
    await db.userRole.deleteMany({ where: { userId: user.id } });
    await db.userRole.createMany({ data: a.roles.map((role) => ({ userId: user.id, role })) });
  }
  // A leftover lock from a throttle test must not block the next run.
  await db.loginThrottle.deleteMany({ where: { identifier: { in: emails.map(hashToken) } } });
    // Courses made by the studio browser tests are removed on every seed.
  await db.course.deleteMany({ where: { title: { startsWith: "E2E studio" } } });
  await db.course.deleteMany({ where: { title: { startsWith: "E2E editor" } } });
  console.log(`Test accounts ready in "${org.name}": ${emails.join(", ")}`);
}

(process.argv.includes("--purge") ? purge() : seed())
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());