import { apiFetch } from "@/lib/api";
import { isUuid } from "@/lib/learning";

// Hands the PDF from the API to the browser, with the learner's own sign-in.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const res = await apiFetch(`/me/certificates/${id}/pdf`);
  if (res.status === 401) return new Response(null, { status: 302, headers: { location: "/login" } });
  if (!res.ok) return new Response("Not found", { status: res.status === 404 ? 404 : 502 });
  return new Response(res.body, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": res.headers.get("content-disposition") ?? 'attachment; filename="certificate.pdf"',
      "cache-control": "private, no-store",
    },
  });
}