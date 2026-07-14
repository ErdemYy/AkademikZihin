import { APP_NAME } from "@akademikzihin/config";
import Link from "next/link";
import type { ReactNode } from "react";

import { AppNavigation } from "@/components/app-navigation";
import { signOutAction } from "@/features/auth/actions";
import { requirePageUser } from "@/lib/supabase/auth";

export default async function ApplicationLayout({ children }: { readonly children: ReactNode }) {
  const user = await requirePageUser();
  const displayName =
    typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name : user.email;
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link className="brand" href="/dashboard">
          {APP_NAME}
        </Link>
        <div className="account-summary">
          <span title={user.email}>{displayName}</span>
          <form action={signOutAction}>
            <button className="text-button" type="submit">
              Çıkış yap
            </button>
          </form>
        </div>
      </header>
      <AppNavigation />
      <main className="app-main" id="main-content">
        {children}
      </main>
    </div>
  );
}
