import type { Metadata } from "next";
import account from "@/components/account/Account.module.css";
import PreferencesForm from "@/components/prefs/PreferencesForm";
import { resolvePrefs } from "@/lib/prefs.server";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Display settings" };

export default async function PreferencesPage() {
  const user = await getCurrentUser();
  const initial = await resolvePrefs(user);

  return (
    <div className="page-wide">
      <h1 className={account.title}>Display settings</h1>
      <p>
        Choose how pages look. Your choices show at once, and nothing is kept until you press Save.
        {user
          ? " Saved settings are kept with your account and follow you to other devices."
          : " Without an account, settings are kept on this device."}
      </p>
      <PreferencesForm initial={initial} signedIn={Boolean(user)} />
    </div>
  );
}
