import Link from "next/link";
import type { PublicProfilePageNavigation } from "@/lib/profile-pages";

export function ProfilePageNavigation({
  username,
  pages,
  current,
  customDomain = false,
}: {
  username: string;
  pages: readonly PublicProfilePageNavigation[number][];
  current?: string;
  customDomain?: boolean;
}) {
  if (pages.length === 0) return null;
  const homeHref = customDomain ? "/" : "/" + username;
  return (
    <nav className="profile-page-navigation" aria-label="Profile pages">
      <Link href={homeHref} aria-current={current ? undefined : "page"}>Home</Link>
      {pages.map((page) => {
        const href = customDomain ? "/" + page.slug : "/" + username + "/" + page.slug;
        const active = current === page.slug;
        return <Link key={page.slug} href={href} aria-current={active ? "page" : undefined}>
          {page.nav_label}
        </Link>;
      })}
    </nav>
  );
}
