import { apiFetch } from "@/lib/api";

export const metadata = { title: "System status" };

export default async function StatusPage() {
  let ok = false;
  try {
    const res = await apiFetch("/health/db");
    ok = res.ok;
  } catch {
    ok = false;
  }

  return (
    <>
      <h1>System status</h1>
      <p role="status">Database connection: {ok ? "working" : "not working"}</p>
    </>
  );
}