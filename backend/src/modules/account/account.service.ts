import { db } from "../../lib/db";
import { reissueForNameChange } from "../certificates/issue";

export async function changeDisplayName(userId: string, name: string) {
  const current = await db.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  if (!current) return null;
  if (current.displayName === name) return { changed: false, certificatesReissued: 0 };

  await db.user.update({ where: { id: userId }, data: { displayName: name } });
  let certificatesReissued = 0;
  try {
    certificatesReissued = await reissueForNameChange(userId);
  } catch (err) {
    // The new name is saved. A missed certificate is picked up by the next change or by an admin.
    console.error("Could not reissue certificates after a name change", err);
  }
  return { changed: true, certificatesReissued };
}