import type { Metadata } from "next";
import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import CenterCard from "@/components/ui/CenterCard";
import Icon from "@/components/ui/Icon";
export const metadata: Metadata = { title: "Your account was deleted", robots: { index: false } };
export default function AccountDeletedPage() {
  return (
    <CenterCard
      icon={CircleCheck}
      title="Your account was deleted"
      actions={
        <Link href="/">
          Go to the home page
          <Icon icon={ArrowRight} />
        </Link>
      }
    >
      <p>
        Your sign-in details and learning records were erased, and you are signed out. Thank you for learning
        with us.
      </p>
    </CenterCard>
  );
}