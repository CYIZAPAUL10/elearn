import { Lock } from "lucide-react";
import CenterCard from "./CenterCard";
export default function AccessNotice({ children }: { children: React.ReactNode }) {
  return (
    <CenterCard icon={Lock} title="You do not have access to this page">
      <p>{children}</p>
    </CenterCard>
  );
}