import { UserPlus } from "lucide-react";
import Link from "next/link";
import styles from "@/app/admin/admin.module.css";
import Icon from "@/components/ui/Icon";
export default function AddPersonLink() {
  return (
    <Link className={styles.mainAction} href="/admin/people/new">
      <Icon icon={UserPlus} />
      Add a person
    </Link>
  );
}
