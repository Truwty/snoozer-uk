import { redirect } from "next/navigation";

export const metadata = { title: "Owner · Achievements", robots: { index: false, follow: false } };

export default function RetiredOwnerBadgesPage(): never {
  redirect("/owner/achievements");
}
