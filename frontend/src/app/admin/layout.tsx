import type { ReactNode } from "react";
import AdminNav from "@/components/admin/AdminNav";
import { getAtSummary } from "@/lib/at.server";
import { getCurrentUser } from "@/lib/session";

// Every admin page gets the same menu. Each page still checks who may see it.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user?.roles.includes("admin")) return children;
  const at = await getAtSummary();
  return (
    <div className="page-wide">
      <AdminNav showAt={at.ok} />
      {children}
    </div>
  );
}
