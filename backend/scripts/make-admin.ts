import "dotenv/config";
import { db } from "../src/lib/db";
import { audit } from "../src/lib/audit";
import { revokeAllSessions } from "../src/modules/auth/session.service";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const orgName = arg("org")?.trim();
  if (!email || !orgName) {
    console.error(
      'Usage: npm run admin:make -- --email you@example.com --org "Organisation name"',
    );
    process.exit(1);
  }

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No account with email ${email}. Register it first.`);
    process.exit(1);
  }

  const org =
    (await db.organization.findFirst({ where: { name: orgName } })) ??
    (await db.organization.create({ data: { name: orgName, contactEmail: email } }));

  if (user.organizationId && user.organizationId !== org.id) {
    console.error("This account already belongs to a different organisation.");
    process.exit(1);
  }

  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { organizationId: org.id } }),
    db.userRole.createMany({
      data: [
        { userId: user.id, role: "admin" },
        { userId: user.id, role: "instructor" },
      ],
      skipDuplicates: true,
    }),
  ]);

  // A role change signs the user out everywhere (TRD 5.1).
  await revokeAllSessions(user.id);
  await audit({
    actorId: null,
    action: "role.granted_by_script",
    entityType: "user",
    entityId: user.id,
    metadata: { organizationId: org.id, roles: ["admin", "instructor"] },
  });

  console.log(`${email} is now admin and instructor of "${org.name}". Sign in again.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());