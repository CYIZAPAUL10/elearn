import { Activity } from "lucide-react";
import CenterCard from "@/components/ui/CenterCard";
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
    <CenterCard icon={Activity} title="System status">
      <p role="status">Database connection: {ok ? "working" : "not working"}</p>
    </CenterCard>
  );
}