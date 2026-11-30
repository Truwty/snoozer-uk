"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { StudioCommandPalette } from "@/components/studio-command-palette";
import { matchStudioNavigation, withStudioProfile } from "@/lib/studio-navigation";

type Props = {
  pageHref?: string;
  pagePublished: boolean;
};

export function StudioTopbar({ pageHref, pagePublished }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedProfile = searchParams.get("profile");
  const match = matchStudioNavigation(pathname);
  const groupLabel = match?.group.label ?? "Manage";
  const pageLabel = match?.item.label ?? "Studio tools";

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
        <div className="studio-topbar-search"><StudioCommandPalette /></div>
        {pageHref && pagePublished && (
          <Link className="studio-topbar-live-link" href={pageHref} target="_blank" rel="noreferrer">
            <span>View live page</span>
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </header>
  );
}
