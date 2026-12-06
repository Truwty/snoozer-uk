import type { ReactNode } from "react";
import { StudioSidebar } from "@/components/studio-sidebar";
import { StudioTopbar } from "@/components/studio-topbar";
import { StudioAccountControl } from "@/components/studio-account-control";
import { readStudioDraft } from "@/lib/profiles-server";
import { studioProfileList, type StudioProfileSummary } from "@/lib/studio-profile-list";
import { sessionClient } from "@/lib/supabase";
import { accountLocale, type AccountLocale } from "@/lib/account-locale";
import "../discovery-shared.css";
import "../discovery-form-controls.css";
import "./studio-discovery.css";
import "./studio-shared.css";
import "./studio-dashboard.css";
import "./studio-dashboard-extra.css";
import "./studio-video-fidelity.css";
import "./studio-video-screens.css";
import "./studio-command-palette.css";
import "./audio/audio-library.css";
import "./studio-refresh.css";
import "./studio-shell-v2.css";
import "./studio-dashboard-phase2.css";
import "./studio-builder-phase3.css";
import "./studio-onboarding.css";
import "./studio-desktop-canvas.css";
import "./studio-design-phase4.css";
import "./studio-templates-phase5.css";
import "./studio-links-phase6.css";
import "./studio-widgets-phase7.css";
import "./studio-security-refresh.css";
import "./studio-achievements.css";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const draft = await readStudioDraft(undefined);
  const published = Boolean(draft && draft.published_revision !== null);
  let locale: AccountLocale = "en-US";
  let profiles: StudioProfileSummary[] = [];

  try {
    const client = await sessionClient();
    const [userResponse, profileResponse] = await Promise.all([
      client.auth.getUser(),
      client.rpc("list_my_profiles"),
    ]);
    locale = accountLocale(userResponse.data.user?.user_metadata?.snoozer_locale);
    const parsedProfiles = studioProfileList.safeParse(profileResponse.data);
    if (!profileResponse.error && parsedProfiles.success) profiles = parsedProfiles.data;
  } catch {
    // Keep Studio navigation available if Auth or the optional profile list is unavailable.
  }

  const pageHref = draft ? "/" + draft.username : undefined;
  const defaultProfileId = draft?.profile_id;

  return (
    <div className="studio-root">
      <StudioSidebar
        locale={locale}
        pageHref={pageHref}
        pagePublished={published}
        profiles={profiles}
        defaultProfileId={defaultProfileId}
        accountFooter={<StudioAccountControl />}
      />
      <div className="studio-main">
        <StudioTopbar
          pageHref={pageHref}
          pagePublished={published}
          profiles={profiles}
          defaultProfileId={defaultProfileId}
        />
        <div className="studio-main-content">{children}</div>
      </div>
    </div>
  );
}
