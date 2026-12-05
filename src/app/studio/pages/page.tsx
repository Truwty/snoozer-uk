import Link from "next/link";
import { redirect } from "next/navigation";
import { accountPlan } from "@/lib/entitlements";
import { profilePagesInventory, profilePageTemplates, profilePagesAnalytics } from "@/lib/profile-pages";
import { readStudioDraft, studioHref, type StudioProfileQuery } from "@/lib/profiles-server";
import { requireAccount } from "@/lib/profiles-server";
import {
  createProfilePage, deleteProfilePage, publishProfilePage, publishProfilePages,
  saveProfilePage, unpublishProfilePage,
} from "./actions";

export const metadata = { title: "Pages · Studio", robots: { index: false, follow: false } };

type Search = StudioProfileQuery & { notice?: string };

const notices: Record<string, string> = {
  invalid: "Check the page details and try again.",
  limit: "Your plan's page allowance has been reached.",
  duplicate: "That page address is already in use.",
  "create-error": "The page could not be created. Try again.",
  created: "Page created. It is still a draft until you publish your pages.",
  conflict: "This page changed in another tab. Reload before saving again.",
  "save-error": "Page settings could not be saved.",
  saved: "Page settings saved.",
  "delete-error": "The page could not be deleted.",
  deleted: "Page deleted.",
  "publish-error": "Your pages could not be published.",
  published: "All current page drafts are now published.",
  "unpublish-error": "The page could not be unpublished.",
  unpublished: "The page is no longer public.",
};

export default async function PagesManagerPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const draft = await readStudioDraft(params.profile);
  if (!draft) redirect("/studio");
  const selected = params.profile === undefined ? undefined : draft.profile_id;
  const { client } = await requireAccount("/studio/pages");
  const [pagesResponse, planResponse, analyticsResponse] = await Promise.all([
    client.rpc("list_my_profile_pages", { p_profile: draft.profile_id }),
    client.rpc("get_my_plan"),
    client.rpc("get_my_profile_pages_analytics", { p_profile: draft.profile_id }),
  ]);
  if (pagesResponse.error) throw new Error("Couldn’t load your profile pages.");
  const pages = profilePagesInventory.parse(pagesResponse.data);
  const plan = accountPlan.safeParse(planResponse.data);
  if (planResponse.error || !plan.success) throw new Error("Couldn’t verify your page allowance.");
  const pageAnalytics = analyticsResponse.error ? [] : profilePagesAnalytics.parse(analyticsResponse.data);
  const analyticsByPage = new Map(pageAnalytics.map((item) => [item.pageId, item]));
  const pageLimit = plan.data.quotas.pages;
  const totalPages = pages.length + 1;

  return <main className="shell stack">
    <header className="studio-page-heading">
      <div>
        <p className="eyebrow">BUILD / PAGES</p>
        <h1>Pages</h1>
        <p className="muted">Build a small website around your profile. Your existing homepage stays at /{draft.username}.</p>
      </div>
      <div className="actions">
        <Link className="button small" href={studioHref("/studio/builder", selected)}>Homepage builder</Link>
        <Link className="button small" href={studioHref("/studio", selected)}>Overview</Link>
      </div>
    </header>

    {params.notice && notices[params.notice] && <p className="message" role="status">{notices[params.notice]}</p>}

    <section className="panel stack">
      <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2>Your page allowance</h2>
          <p className="muted">The homepage counts as one page. This allowance is separate from how many Snoozer profiles your account can own.</p>
        </div>
        <strong>{totalPages} / {pageLimit}</strong>
      </div>
      <div className="studio-progress-track" role="progressbar" aria-label="Profile page allowance" aria-valuemin={0} aria-valuemax={pageLimit} aria-valuenow={totalPages}>
        <span style={{ width: Math.min(100, totalPages / pageLimit * 100) + "%" }} />
      </div>
      <p className="muted">Your plan: {plan.data.plan.toUpperCase()} · {Math.max(0, pageLimit - totalPages)} additional {pageLimit - totalPages === 1 ? "page" : "pages"} available</p>
    </section>

    <section className="panel stack">
      <div>
        <h2>Create a page</h2>
        <p className="muted">Examples: About, Portfolio, Projects, Contact or FAQ. Addresses use lowercase letters, numbers and hyphens.</p>
      </div>
      {totalPages >= pageLimit
        ? <p className="muted">You have used all pages in your current allowance.</p>
        : <form action={createProfilePage} className="stack">
          <input type="hidden" name="profile" value={draft.profile_id}/>
          <label htmlFor="new-page-template">Starting layout</label>
          <select id="new-page-template" name="template" defaultValue="blank">
            {profilePageTemplates.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}
          </select>
          <p className="muted">Templates add editable starter blocks, hidden until you review them.</p>
          <label htmlFor="new-page-title">Page title</label>
          <input id="new-page-title" name="title" required maxLength={70} placeholder="About me"/>
          <label htmlFor="new-page-slug">Page address</label>
          <input id="new-page-slug" name="slug" maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="about (generated from title when blank)"/>
          <button className="button" type="submit">Create page</button>
        </form>}
    </section>

    <section className="stack">
      <div>
        <h2>Published pages and drafts</h2>
        <p className="muted">Changes remain private until you publish. Publishing here updates every page draft together.</p>
      </div>
      <div className="panel stack">
        <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <strong>Homepage</strong>
            <p className="muted">/{draft.username} · managed by the existing Page Builder</p>
          </div>
          <span className="badge">{draft.published_revision === null ? "Unpublished" : "Live"}</span>
        </div>
        <Link className="button small" href={studioHref("/studio/builder", selected)}>Edit homepage</Link>
      </div>
      {pages.length === 0 ? <div className="panel"><p>No additional pages yet.</p></div> : pages.map((page) => {
        const live = page.published_revision !== null;
        return <article className="panel stack" key={page.id}>
          <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3>{page.title}</h3>
              <p className="muted">/{draft.username}/{page.slug} · Draft revision {page.revision}</p>
              <p className="muted" aria-label="Page analytics">
                {analyticsByPage.get(page.id)?.views ?? 0} views · {analyticsByPage.get(page.id)?.clicks ?? 0} link clicks
                {analyticsByPage.get(page.id)?.retentionDays ? " · " + analyticsByPage.get(page.id)?.retentionDays + " day retention" : ""}
              </p>
            </div>
            <span className="badge">{live ? "Live" : page.is_published ? "Draft" : "Unpublished"}</span>
          </div>
          <form action={saveProfilePage} className="stack">
            <input type="hidden" name="profile" value={draft.profile_id}/>
            <input type="hidden" name="page" value={page.id}/>
            <input type="hidden" name="revision" value={page.revision}/>
            <div className="grid">
              <div className="stack">
                <label htmlFor={"title-" + page.id}>Page title</label>
                <input id={"title-" + page.id} name="title" required maxLength={70} defaultValue={page.title}/>
              </div>
              <div className="stack">
                <label htmlFor={"slug-" + page.id}>Address slug</label>
                <input id={"slug-" + page.id} name="slug" required maxLength={48} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={page.slug}/>
              </div>
              <div className="stack">
                <label htmlFor={"nav-" + page.id}>Navigation label</label>
                <input id={"nav-" + page.id} name="nav_label" required maxLength={32} defaultValue={page.nav_label}/>
              </div>
              <div className="stack">
                <label htmlFor={"order-" + page.id}>Navigation order</label>
                <input id={"order-" + page.id} name="sort_order" type="number" min={1} max={49} required defaultValue={page.sort_order}/>
              </div>
            </div>
            <div className="actions">
              <label><input type="checkbox" name="show_in_nav" defaultChecked={page.show_in_nav}/> Show in navigation</label>
              <label><input type="checkbox" name="indexable" defaultChecked={page.indexable}/> Allow search engines to index this page</label>
            </div>
            <div className="stack">
              <label htmlFor={"seo-title-" + page.id}>SEO title</label>
              <input id={"seo-title-" + page.id} name="seo_title" maxLength={70} defaultValue={page.seo_title} placeholder="Use page title when blank"/>
              <label htmlFor={"seo-description-" + page.id}>SEO description</label>
              <textarea id={"seo-description-" + page.id} name="seo_description" maxLength={160} rows={2} defaultValue={page.seo_description} placeholder="Use page introduction when blank"/>
            </div>
            <div className="actions">
              <Link className="button small" href={"/studio/pages/" + page.id + "?profile=" + encodeURIComponent(draft.profile_id)}>Edit content</Link>
              <button className="button small" type="submit">Save page settings</button>
              {live && <Link className="button small" href={"/" + draft.username + "/" + page.slug} target="_blank" rel="noreferrer">View live page ↗</Link>}
            </div>
          </form>
          <div className="actions">
            {!page.is_published && <form action={publishProfilePage}>
              <input type="hidden" name="profile" value={draft.profile_id}/>
              <input type="hidden" name="page" value={page.id}/>
              <input type="hidden" name="revision" value={page.revision}/>
              <input type="hidden" name="username" value={draft.username}/>
              <button className="button small" type="submit">Publish page</button>
            </form>}
            {live && <form action={unpublishProfilePage}>
              <input type="hidden" name="profile" value={draft.profile_id}/>
              <input type="hidden" name="page" value={page.id}/>
              <input type="hidden" name="revision" value={page.revision}/>
              <button className="button small secondary" type="submit">Unpublish</button>
            </form>}
            <form action={deleteProfilePage}>
              <input type="hidden" name="profile" value={draft.profile_id}/>
              <input type="hidden" name="page" value={page.id}/>
              <input type="hidden" name="revision" value={page.revision}/>
              <button className="button small danger" type="submit">Delete page</button>
            </form>
          </div>
        </article>;
      })}
      {pages.length > 0 && <form action={publishProfilePages} className="panel">
        <input type="hidden" name="profile" value={draft.profile_id}/>
        <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <p className="muted">Publish all saved page drafts in one database transaction.</p>
          <button className="button" type="submit">Publish active pages</button>
        </div>
      </form>}
    </section>
  </main>;
}
