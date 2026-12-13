import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url), 303);

  const back = (code: string) => NextResponse.redirect(new URL(`/account?export=${code}`, req.url), 303);

  const forwarded = (await headers()).get("x-forwarded-for");
  let res: Response;
  try {
    res = await apiFetch("/me/data-export", forwarded ? { headers: { "x-forwarded-for": forwarded } } : {});
  } catch {
    return back("failed");
  }
  if (res.status === 429) return back("busy");
  if (!res.ok) return back("failed");

  return new NextResponse(res.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": res.headers.get("content-disposition") ?? 'attachment; filename="my-data.json"',
      "Cache-Control": "no-store",
    },
  });
}