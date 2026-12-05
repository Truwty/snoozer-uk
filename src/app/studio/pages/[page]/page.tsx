import { notFound, redirect } from "next/navigation";
import { ProfilePageContentEditor } from "@/components/profile-page-content-editor";
import { studioProfilePage } from "@/lib/profile-pages";
import { readStudioDraft, requireAccount, type StudioProfileQuery } from "@/lib/profiles-server";

type Search = StudioProfileQuery & { notice?: string };
type Props = { params: Promise<{ page: string }>; searchParams: Promise<Search> };

const notices: Record<string, string> = {
  "content-saved": "Page content saved as a new private revision. Publish from Pages when it is ready.",
  conflict: "This page changed in another tab. Reload it before saving again.",
  "invalid-content": "Some page content is invalid. Check required fields and links.",
  "content-error": "Page content could not be saved.",
  invalid: "Check the page content and try again.",
};

export const metadata = { title: "Edit page · Studio", robots: { index: false, follow: false } };

export default async function PageContentEditor({ params, searchParams }: Props) {
  const [{ page: pageId }, query] = await Promise.all([params, searchParams]);
  const draft = await readStudioDraft(query.profile);
  if (!draft) redirect("/studio");
  const { client } = await requireAccount("/studio/pages/" + pageId);
  const { data, error } = await client.rpc("get_my_profile_page", {
    p_profile: draft.profile_id,
    p_page: pageId,
  });
  if (error || data === null) notFound();
  const parsed = studioProfilePage.safeParse(data);
  if (!parsed.success) throw new Error("Page draft returned an invalid payload.");

  return <>
    {query.notice && notices[query.notice] && <p className="message" role="status">{notices[query.notice]}</p>}
    <ProfilePageContentEditor
      profileId={draft.profile_id}
      username={draft.username}
      page={parsed.data}
      initialContent={parsed.data.content}
    />
  </>;
}
