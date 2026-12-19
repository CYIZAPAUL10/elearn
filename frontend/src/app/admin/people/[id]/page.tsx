import type { Metadata } from "next";
import AccessNotice from "@/components/ui/AccessNotice";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { changeRolesAction, setAccessAction } from "@/app/actions/people";
import styles from "@/app/admin/admin.module.css";
import PageNotice from "@/components/auth/PageNotice";
import Breadcrumb from "@/components/learner/Breadcrumb";
import AdminHeader from "@/components/admin/AdminHeader";
import ManageBar from "@/components/admin/ManageBar";
import LoadError from "@/components/learner/LoadError";
import SubmitButton from "@/components/ui/SubmitButton";
import UrlNotice from "@/components/ui/UrlNotice";
import { isUuid } from "@/lib/learning";
import { ROLE_HELP, ROLE_LABEL, ROLE_ORDER, accountStatusLabel, roleList } from "@/lib/people";
import { getPeople } from "@/lib/people.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Manage a person", robots: { index: false } };

const NOTICES: Record<string, { text: string; ok: boolean }> = {
  roles_saved: {
    text: "The roles were saved. The person was signed out and will get the new roles the next time they sign in.",
    ok: true,
  },
  roles_same: { text: "The roles were already set this way. Nothing changed.", ok: true },
  disabled: {
    text: "The account was disabled. The person was signed out and cannot sign in until you enable it again.",
    ok: true,
  },
  enabled: { text: "The account was enabled. The person can sign in again.", ok: true },
  status_same: { text: "Nothing changed. The account was already in that state.", ok: true },
  no_roles: { text: "Choose at least one role.", ok: false },
  refused: { text: "This change is not allowed.", ok: false },
  busy: { text: "Too many changes in a row. Wait a minute and try again.", ok: false },
  failed: { text: "The change could not be saved. Please try again.", ok: false },
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
};

export default async function ManagePersonPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.roles.includes("admin")) {
    return (
      <AccessNotice>This page is for organisation admins. Ask your organisation if you need access.</AccessNotice>
    );
  }

  const [{ notice }, result] = await Promise.all([searchParams, getPeople()]);
  if (!result.ok) {
    if (result.status === 401) redirect("/login");
    return <LoadError />;
  }
  const person = result.data.find((m) => m.id === id);
  if (!person) notFound();

  const flash = notice && Object.hasOwn(NOTICES, notice) ? NOTICES[notice] : null;
  const isMe = person.id === user.id;
  const disabled = person.status === "disabled";

  return (
    <>
      {flash?.ok ? <UrlNotice message={flash.text} /> : null}
      {flash && !flash.ok ? <PageNotice message={flash.text} /> : null}
      <Breadcrumb
        items={[
          { label: "Manage your organisation", href: "/admin" },
          { label: "People", href: "/admin/people" },
          { label: person.displayName },
        ]}
      />
      <AdminHeader kind="people">Manage {person.displayName}</AdminHeader>

      <dl className={styles.facts}>
        <dt>Signs in with</dt>
        <dd>{person.email ?? person.username ?? "Not set"}</dd>
        <dt>Roles</dt>
        <dd>{roleList(person.roles)}</dd>
        <dt>Account</dt>
        <dd>{accountStatusLabel(person.status)}</dd>
      </dl>
      <ManageBar />

      {isMe ? (
        <p>
          This is your account. You cannot change your own roles or disable yourself. Ask another admin if
          you need a change.
        </p>
      ) : (
        <>
          {disabled ? null : (
            <section aria-labelledby="roles-heading" className={styles.section}>
              <h2 id="roles-heading">Roles</h2>
              <p>
                Saving a change to the roles signs the person out on every device. They get the new roles the
                next time they sign in.
              </p>
              <form action={changeRolesAction}>
                <input type="hidden" name="id" value={person.id} />
                <fieldset className={styles.fieldset}>
                  <legend>Roles for {person.displayName}</legend>
                  <div className={styles.checkList}>
                    {ROLE_ORDER.map((r) => (
                      <div key={r} className={styles.checkRow}>
                        <input
                          type="checkbox"
                          id={`role-${r}`}
                          name="roles"
                          value={r}
                          defaultChecked={person.roles.includes(r)}
                          aria-describedby={`role-${r}-help`}
                        />
                        <label htmlFor={`role-${r}`}>{ROLE_LABEL[r]}</label>
                        <span id={`role-${r}-help`}>{ROLE_HELP[r]}</span>
                      </div>
                    ))}
                  </div>
                </fieldset>
                <SubmitButton>Save roles</SubmitButton>
              </form>
            </section>
          )}

          <section aria-labelledby="access-heading" className={styles.section}>
            <h2 id="access-heading">Account access</h2>
            {disabled ? (
              <>
                <p>
                  This account is disabled, so {person.displayName} cannot sign in. Their progress and
                  certificates are kept. Enabling the account lets them sign in again.
                </p>
                <form action={setAccessAction}>
                  <input type="hidden" name="id" value={person.id} />
                  <input type="hidden" name="to" value="enable" />
                  <SubmitButton>Enable this account</SubmitButton>
                </form>
              </>
            ) : (
              <>
                <p>
                  Disabling the account signs {person.displayName} out on every device and stops them from
                  signing in. Nothing is deleted, and you can enable the account again at any time.
                </p>
                <form action={setAccessAction}>
                  <input type="hidden" name="id" value={person.id} />
                  <input type="hidden" name="to" value="disable" />
                  <SubmitButton>Disable this account</SubmitButton>
                </form>
              </>
            )}
          </section>
        </>
      )}

      <p>
        <Link href="/admin/people">Back to the list of people</Link>
      </p>
    </>
  );
}