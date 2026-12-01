"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { StudioProfileSummary } from "@/lib/studio-profile-list";

type Props = {
  profiles: readonly StudioProfileSummary[];
  defaultProfileId?: string;
};

export function StudioProfileSwitcher({ profiles, defaultProfileId }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  if (profiles.length === 0) return null;

  const requested = searchParams.get("profile");
  const current = profiles.find((profile) => profile.id === requested)
    ?? profiles.find((profile) => profile.id === defaultProfileId)
    ?? profiles[0];

  if (profiles.length === 1) {
    return (
      <div className="studio-profile-switcher studio-profile-switcher-static" aria-label="Active profile">
        <span className="studio-profile-switcher-label">PROFILE</span>
        <strong>@{current.username}</strong>
      </div>
    );
  }

  function changeProfile(profileId: string) {
    // Only IDs returned by the verified-owner RPC may be selected in the UI.
    if (!profiles.some((profile) => profile.id === profileId)) return;

    const params = new URLSearchParams(searchParams.toString());
    params.set("profile", profileId);
    const query = params.toString();
    const hash = typeof window === "undefined" ? "" : window.location.hash;
    router.push(pathname + (query ? "?" + query : "") + hash);
  }

  return (
    <label className="studio-profile-switcher" aria-label="Switch active profile">
      <span className="studio-profile-switcher-label">PROFILE</span>
      <select
        aria-label="Switch active profile"
        value={current.id}
        onChange={(event) => changeProfile(event.target.value)}
      >
        {profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            @{profile.username}{profile.published ? " · Live" : " · Draft"}
          </option>
        ))}
      </select>
    </label>
  );
}
