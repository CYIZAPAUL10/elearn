import { db } from "../../lib/db";

export const DELETE_PHRASE = "delete my account";
export const ERASED_NAME = "Deleted account";

// Capital letters and extra spaces do not matter.
export function phraseMatches(input: unknown): boolean {
  return typeof input === "string" && input.trim().replace(/\s+/g, " ").toLowerCase() === DELETE_PHRASE;
}

export type EraseResult = "deleted" | "not_allowed" | "not_found";

// POLICY (the NGO's decision, to be confirmed by its legal adviser): certificates keep the name of
// their owner and stay verifiable. Nothing below touches the certificate table. The user row stays as
// an empty shell because certificates point to it, and enrolments are marked withdrawn (not deleted)
// because deleting an enrolment would delete its certificates.
export async function eraseAccount(userId: string): Promise<EraseResult> {
  return db.$transaction(
    async (tx): Promise<EraseResult> => {
      const user = await tx.user.findUnique({ where: { id: userId }, include: { roles: true } });
      if (!user) return "not_found";
      if (user.status !== "active" || user.roles.length !== 1 || user.roles[0]!.role !== "learner") {
        return "not_allowed";
      }

      await tx.session.deleteMany({ where: { userId } });
      await tx.lessonProgress.deleteMany({ where: { userId } });
      await tx.quizAttempt.deleteMany({ where: { userId } });
      await tx.displayPreference.deleteMany({ where: { userId } });
      await tx.userAtProfile.deleteMany({ where: { userId } });
      await tx.passwordResetCode.deleteMany({ where: { userId } });
      await tx.authIdentity.deleteMany({ where: { userId } });
      if (user.email) {
        await tx.invitation.deleteMany({ where: { email: { equals: user.email, mode: "insensitive" } } });
      }
      await tx.enrollment.updateMany({ where: { userId }, data: { status: "withdrawn" } });
      await tx.user.update({
        where: { id: userId },
        data: {
          email: null,
          emailVerifiedAt: null,
          username: null,
          passwordHash: null,
          displayName: ERASED_NAME,
          lastLoginAt: null,
          status: "deleted",
        },
      });
      return "deleted";
    },
    { timeout: 20_000, maxWait: 10_000 },
  );
}