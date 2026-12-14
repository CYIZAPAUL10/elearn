import type { Metadata } from "next";
import { ArrowRight, Compass } from "lucide-react";
import Link from "next/link";
import CenterCard from "@/components/ui/CenterCard";
import Icon from "@/components/ui/Icon";
export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <CenterCard
      icon={Compass}
      title="Page not found"
      actions={
        <Link href="/">
          Go to the home page
          <Icon icon={ArrowRight} />
        </Link>
      }
    >
      <p>
        We could not find the page you asked for. The address may be mistyped, or the page may have moved.
      </p>
    </CenterCard>
  );
}