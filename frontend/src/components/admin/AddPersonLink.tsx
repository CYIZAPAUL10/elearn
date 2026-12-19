import Link from "next/link";
import formStyles from "@/components/ui/Form.module.css";
export default function AddPersonLink() {
  return (
    <div className={formStyles.actions}>
      <Link className={formStyles.secondaryButton} href="/admin/people/new">
        Add a person
      </Link>
    </div>
  );
}