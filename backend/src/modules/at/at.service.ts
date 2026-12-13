import { db } from "../../lib/db";
import { aggregate } from "./aggregate";
import { decrypt, encrypt, type AtKey } from "./crypto";
import { cleanSelection } from "./options";

// Bump this when the consent text changes. It is stored with each person's agreement.
// The current text is a DRAFT until the NGO's legal adviser approves it.
export const CONSENT_VERSION = "2026-12-draft-1";

export async function saveProfile(userId: string, selection: string[], keys: AtKey[]) {
  const key = keys[0];
  if (!key) throw new Error("No AT key is configured.");
  const selfReport = encrypt(JSON.stringify(selection), key, userId);
  const existing = await db.userAtProfile.findUnique({ where: { userId }, select: { userId: true } });
  const now = new Date();
  await db.userAtProfile.upsert({
    where: { userId },
    create: { userId, selfReport, consentAt: now, consentTextVersion: CONSENT_VERSION },
    update: { selfReport, consentAt: now, consentTextVersion: CONSENT_VERSION },
  });
  return { created: !existing };
}

// Returns null when there is no agreement, or when the stored data cannot be read with the keys.
export async function readProfile(userId: string, keys: AtKey[]) {
  const row = await db.userAtProfile.findUnique({ where: { userId } });
  if (!row) return null;
  try {
    const selection = cleanSelection(JSON.parse(decrypt(row.selfReport, keys, userId)));
    if (!selection) return null;
    return { selection, consentAt: row.consentAt, version: row.consentTextVersion };
  } catch {
    return null;
  }
}

export async function withdrawProfile(userId: string): Promise<boolean> {
  const r = await db.userAtProfile.deleteMany({ where: { userId } });
  return r.count > 0;
}

// Totals for one organisation. Names never leave this function.
export async function loadSummary(organizationId: string, keys: AtKey[]) {
  const rows = await db.userAtProfile.findMany({
    where: { user: { organizationId, status: "active" } },
    select: { userId: true, selfReport: true },
    take: 20000,
  });
  const selections: string[][] = [];
  for (const r of rows) {
    try {
      const s = cleanSelection(JSON.parse(decrypt(r.selfReport, keys, r.userId)));
      if (s) selections.push(s);
    } catch {
      // unreadable data is left out of the totals
    }
  }
  return aggregate(selections);
}