"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { StudioCommandPalette } from "@/components/studio-command-palette";
import { StudioProfileSwitcher } from "@/components/studio-profile-switcher";
import type { StudioProfileSummary } from "@/lib/studio-profile-list";
import { matchStudioNavigation, withStudioProfile } from "@/lib/studio-navigation";

type Props = {
  pageHref?: string;
  pagePublished: boolean;
  profiles?: readonly StudioProfileSummary[];
  defaultProfileId?: string;
};

export function StudioTopbar({ pageHref, pagePublished, profiles = [], defaultProfileId }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedProfile = searchParams.get("profile");
  const match = matchStudioNavigation(pathname);
  const groupLabel = match?.group.label ?? "Manage";
  const pageLabel = match?.item.label ?? "Studio tools";
  const activeProfile = profiles.find((profile) => profile.id === selectedProfile)
    ?? profiles.find((profile) => profile.id === defaultProfileId);
  const resolvedPageHref = activeProfile ? "/" + activeProfile.username : pageHref;
  const resolvedPagePublished = activeProfile ? activeProfile.published : pagePublished;

  return (
    <header className="studio-topbar">
      <nav className="studio-topbar-breadcrumb" aria-label="Studio breadcrumb">
        <Link href={withStudioProfile("/studio", selectedProfile)}>Studio</Link>
        <span aria-hidden="true">/</span>
        <span className="studio-topbar-group">{groupLabel}</span>
        <span aria-hidden="true">/</span>
        <strong aria-current="page">{pageLabel}</strong>
      </nav>
      <div className="studio-topbar-actions">
        <StudioProfileSwitcher profiles={profiles} defaultProfileId={defaultProfileId} />
        <div className="studio-topbar-search"><StudioCommandPalette /></div>
        {resolvedPageHref && resolvedPagePublished && (
          <Link className="studio-topbar-live-link" href={resolvedPageHref} target="_blank" rel="noreferrer" aria-label="View live page">
            <span>View live page</span>
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </header>
  );
}
