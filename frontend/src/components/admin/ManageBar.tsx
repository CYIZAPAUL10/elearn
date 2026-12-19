"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import formStyles from "@/components/ui/Form.module.css";
// Sits on a person's page. It reads the person from the address, so it needs no props.
export default function ManageBar() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className={formStyles.actions}>
      <Link className={formStyles.secondaryButton} href={`/admin/people/${id}/edit`}>
        Edit details, set password or delete
      </Link>
    </div>
  );
}