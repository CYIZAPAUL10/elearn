import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { isUuid } from "@/lib/learning";
import { getCurrentUser } from "@/lib/session";

export async function GET(req: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  if (!isUuid(courseId)) return new NextResponse("Not found", { status: 404 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const back = (code: string) =>
    NextResponse.redirect(new URL(`/reports/${courseId}?export=${code}`, req.url), 303);

  // Pass the visitor's address on, so the rate limit applies to them and not to the whole site.
  const forwarded = (await headers()).get("x-forwarded-for");
  let res: Response;
  try {
    res = await apiFetch(`/courses/${courseId}/report.csv`, forwarded ? { headers: { "x-forwarded-for": forwarded } } : {});
  } catch {
    return back("failed");
  }
  if (res.status === 409) return back("too_many");
  if (res.status === 429) return back("busy");
  if (!res.ok) return back("failed");

  return new NextResponse(res.body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report-${courseId}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}