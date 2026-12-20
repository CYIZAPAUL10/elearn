import "server-only";
import { cache } from "react";
import { apiFetch } from "./api";
import type { CertificateDesign, DesignImages } from "./certificate-design";
import type { Fetched } from "./learning";
export type MyCertificate = {
  id: string;
  courseId: string;
  courseTitle: string;
  organizationName: string;
  recipientName: string;
  issuedAt: string;
  code: string;
  verificationEnabled: boolean;
  superseded: boolean;
};
export type Verification =
  | { valid: true; name: string; course: string; organization: string; date: string }
  | { valid: false; status: "replaced" };
async function getJson<T>(path: string): Promise<Fetched<T>> {
  try {
    const res = await apiFetch(path);
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}
export const getMyCertificates = cache(() =>
  getJson<{ certificates: MyCertificate[] }>("/me/certificates"),
);
// design is null for a certificate issued before designs existed.
export const getMyCertificate = cache((id: string) =>
  getJson<{ certificate: MyCertificate; design: CertificateDesign | null; images: DesignImages | null }>(
    `/me/certificates/${id}`,
  ),
);
export type VerifyOutcome =
  | { kind: "found"; result: Verification }
  | { kind: "unknown" }
  | { kind: "busy" }
  | { kind: "error" };
// Public check: the same answer for a code that does not exist and one its owner switched off.
export async function verifyCertificate(code: string): Promise<VerifyOutcome> {
  try {
    const res = await apiFetch(`/verify/${code}`);
    if (res.status === 404) return { kind: "unknown" };
    if (res.status === 429) return { kind: "busy" };
    if (!res.ok) return { kind: "error" };
    return { kind: "found", result: (await res.json()) as Verification };
  } catch {
    return { kind: "error" };
  }
}