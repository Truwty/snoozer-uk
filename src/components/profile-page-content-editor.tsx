"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { TextSectionsEditor } from "@/components/text-sections-editor";
import { ProfileBlocksEditor } from "@/components/profile-blocks-editor";
import { makeProfileBlock, type ProfileBlock } from "@/lib/profile-blocks";
import { defaultProfileWidgets } from "@/lib/profile-widgets";
import { ProfileWidgetsEditor } from "@/components/profile-widgets-editor";
import { ExpandedProfileWidgetsEditor } from "@/components/expanded-profile-widgets-editor";
import { normalizeProfilePageLayout } from "@/lib/profile-layout";
import type { ProfilePageContent, ProfilePageSummary } from "@/lib/profile-pages";
import { saveProfilePageContent } from "@/app/studio/pages/actions";

type Props = {
  profileId: string;
  username: string;
  page: ProfilePageSummary;
  initialContent: ProfilePageContent;
};

const blockChoices: Array<{ type: ProfileBlock["type"]; label: string }> = [
  { type: "heading", label: "Heading" },
  { type: "about", label: "About" },
  { type: "callout", label: "Callout" },
  { type: "quote", label: "Quote" },
  { type: "project", label: "Project" },
  { type: "skills", label: "Skills" },
  { type: "cta", label: "Call to action" },
  { type: "divider", label: "Divider" },
  { type: "countdown", label: "Countdown" },
  { type: "stats", label: "Statistics" },
];

export function ProfilePageContentEditor({ profileId, username, page, initialContent }: Props) {
  const [sections, setSections] = useState(initialContent.sections);
  const [blocks, setBlocks] = useState(initialContent.blocks);
  const [links, setLinks] = useState(initialContent.links);
  const [widgets, setWidgets] = useState(initialContent.widgets ?? defaultProfileWidgets);
  const [newBlockType, setNewBlockType] = useState<ProfileBlock["type"]>("heading");

  const content = useMemo<ProfilePageContent>(() => {
    const base = {
      ...initialContent,
      sections,
      blocks,
      links,
      widgets,
    };
    return {
      ...base,
      pageLayout: normalizeProfilePageLayout(initialContent.pageLayout, { ...base, gallery: [] }),
    };
  }, [initialContent, sections, blocks, links, widgets]);

  function addBlock() {
    if (blocks.length >= 32) return;
    setBlocks((current) => [...current, makeProfileBlock(newBlockType)]);
  }

  function updateLink(index: number, patch: Partial<(typeof links)[number]>) {
    setLinks((current) => current.map((item, position) => position === index ? { ...item, ...patch } : item));
  }

  function addLink() {
    if (links.length >= 20) return;
    setLinks((current) => [...current, { label: "", url: "", mode: "text" }]);
  }

  return <main className="shell stack">
    <header className="studio-page-heading">
      <div>
        <p className="eyebrow">BUILD / PAGES / EDITOR</p>
        <h1>Edit {page.title}</h1>
        <p className="muted">/{username}/{page.slug} · Draft revision {page.revision}</p>
      </div>
      <div className="actions">
        <Link className="button small" href={"/studio/pages?profile=" + encodeURIComponent(profileId)}>Back to Pages</Link>
        {page.published_revision !== null && <Link className="button small" href={"/" + username + "/" + page.slug} target="_blank" rel="noreferrer">View live page ↗</Link>}
      </div>
    </header>

    <section className="panel stack">
      <h2>Page content</h2>
      <p className="muted">Use sections and blocks to build the page. New blocks start hidden until you make them visible. Changes are saved to this page only.</p>
    </section>

    <section className="panel stack">
      <TextSectionsEditor sections={sections} onChange={setSections}/>
    </section>

    <section className="panel stack">
      <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h2>Custom blocks</h2>
          <p className="muted">Add projects, skills, calls to action, statistics and more.</p>
        </div>
        <span>{blocks.length} / 32</span>
      </div>
      <div className="actions">
        <label className="stack">
          <span>Block type</span>
          <select value={newBlockType} onChange={(event) => setNewBlockType(event.target.value as ProfileBlock["type"])}>
            {blockChoices.map((choice) => <option key={choice.type} value={choice.type}>{choice.label}</option>)}
          </select>
        </label>
        <button type="button" className="button" disabled={blocks.length >= 32} onClick={addBlock}>Add block</button>
      </div>
      <ProfileBlocksEditor blocks={blocks} onChange={setBlocks}/>
    </section>

    <section className="panel stack">
      <div>
        <h2>Page links</h2>
        <p className="muted">These links belong to this page, not your homepage.</p>
      </div>
      {links.map((item, index) => <article className="link-editor stack" key={index}>
        <label>Link label
          <input maxLength={80} value={item.label} onChange={(event) => updateLink(index, { label: event.target.value })}/>
        </label>
        <label>Destination URL
          <input type="url" maxLength={2048} placeholder="https://" value={item.url}
            onChange={(event) => updateLink(index, { url: event.target.value })}/>
        </label>
        <label className="check">
          <input type="checkbox" checked={item.hidden === true}
            onChange={(event) => updateLink(index, { hidden: event.target.checked || undefined })}/>
          Hide this link
        </label>
        <div className="actions">
          <button type="button" className="button small" disabled={index === 0} onClick={() => setLinks((current) => {
            const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next;
          })}>Move up</button>
          <button type="button" className="button small" disabled={index === links.length - 1} onClick={() => setLinks((current) => {
            const next = [...current]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; return next;
          })}>Move down</button>
          <button type="button" className="button small danger" onClick={() => setLinks((current) => current.filter((_, position) => position !== index))}>Remove</button>
        </div>
      </article>)}
      <button type="button" className="button" disabled={links.length >= 20} onClick={addLink}>Add link</button>
    </section>


    <section className="panel stack">
      <div>
        <h2>Interactive widgets</h2>
        <p className="muted">These Guestbook, Poll and Reactions widgets are page-specific. Each additional page has its own entries, votes and reactions.</p>
      </div>
      <ProfileWidgetsEditor value={widgets} onChange={setWidgets}/>
      <ExpandedProfileWidgetsEditor value={widgets} onChange={setWidgets}/>
    </section>
    <form action={saveProfilePageContent} className="panel stack">
      <input type="hidden" name="profile" value={profileId}/>
      <input type="hidden" name="page" value={page.id}/>
      <input type="hidden" name="revision" value={page.revision}/>
      <input type="hidden" name="content" value={JSON.stringify(content)}/>
      <div className="actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <p className="muted">Saving creates a new private revision. The live page stays unchanged until you publish from Pages.</p>
        <button className="button" type="submit">Save page content</button>
      </div>
    </form>
  </main>;
}
