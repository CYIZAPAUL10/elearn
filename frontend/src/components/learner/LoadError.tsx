import { ArrowRight, CloudOff } from "lucide-react";
import Link from "next/link";
import CenterCard from "@/components/ui/CenterCard";
import Icon from "@/components/ui/Icon";
export default function LoadError() {
  return (
    <CenterCard
      icon={CloudOff}
      title="We could not load this page"
      actions={
        <Link href="/dashboard">
          Back to your dashboard
          <Icon icon={ArrowRight} />
        </Link>
      }
    >
      <p>Please try again in a few minutes. If it keeps happening, tell your organisation.</p>
    </CenterCard>
  );
}