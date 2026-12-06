"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { NewsletterBlock } from "@/lib/newsletter";

type Draft = {
  id?: string;
  revision?: number;
  title: string;
  subject: string;
  preheader: string;
  blocks: NewsletterBlock[];
};

function makeBlock(type: NewsletterBlock["type"]): NewsletterBlock {
  const id = crypto.randomUUID();
  if (type === "heading") return { id, type, text: "A new heading" };
  if (type === "paragraph") return { id, type, text: "Write your update here." };
  if (type === "quote") return { id, type, text: "A short quote.", attribution: "" };
  if (type === "image") return { id, type, url: "https://example.com/image.jpg", alt: "Image description" };
  if (type === "button") return { id, type, url: "https://example.com", label: "Read more" };
  if (type === "spacer") return { id, type, size: "medium" };
  return { id, type };
}

function makeTemplate(name: string): NewsletterBlock[] {
  const heading = (text: string): NewsletterBlock => ({ id: crypto.randomUUID(), type: "heading", text });
  const paragraph = (text: string): NewsletterBlock => ({ id: crypto.randomUUID(), type: "paragraph", text });
  const divider = (): NewsletterBlock => ({ id: crypto.randomUUID(), type: "divider" });
  const button = (): NewsletterBlock => ({
    id: crypto.randomUUID(), type: "button", url: "https://example.com", label: "Read the full update",
  });
  if (name === "creator") {
    return [
      { id: crypto.randomUUID(), type: "image", url: "https://example.com/cover.jpg", alt: "Newsletter cover image" },
      heading("A fresh update"),
      paragraph("Share what you have been making and what is coming next."),
      button(),
    ];
  }
  if (name === "professional") {
    return [
      heading("Monthly update"),
      paragraph("A clear summary of this month’s news and important announcements."),
      divider(),
      { id: crypto.randomUUID(), type: "quote", text: "A useful quote.", attribution: "Your name" },
    ];
  }
  if (name === "premium") {
    return [
      heading("The latest from the studio"),
      { id: crypto.randomUUID(), type: "quote", text: "A short note to your audience.", attribution: "Your name" },
      paragraph("A considered update with a little more detail."),
      button(),
    ];
  }
  return [heading("Your latest update"), paragraph("Write something your audience will find useful."), divider()];
}

export function NewsletterEditor({ profileId, draft }: { profileId: string; draft: Draft }) {
  const router = useRouter();
  const [blocks, setBlocks] = useState(draft.blocks);
  const [title, setTitle] = useState(draft.title);
  const [subject, setSubject] = useState(draft.subject);
  const [preheader, setPreheader] = useState(draft.preheader);
  const [campaignId, setCampaignId] = useState(draft.id ?? "");
  const [revision, setRevision] = useState<number | null>(draft.revision ?? null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<"clean" | "dirty" | "saving" | "saved" | "error">("clean");
  const [saveTick, setSaveTick] = useState(0);
  const editVersion = useRef(0);
  const saving = useRef(false);
  const serializedBlocks = useMemo(() => JSON.stringify(blocks), [blocks]);

  function markChanged() {
    editVersion.current += 1;
    setDirty(true);
    setSaveState("dirty");
  }

  useEffect(() => {
    if (!dirty) return;
    const version = editVersion.current;
    const timer = window.setTimeout(async () => {
      if (saving.current) return;
      saving.current = true;
      let retryAfterSave = false;
      setSaveState("saving");
      try {
        const response = await fetch("/api/v1/newsletter/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profile: profileId,
            campaign: campaignId || null,
            revision,
            title,
            subject,
            preheader,
            blocks,
          }),
        });
        const result = await response.json() as { id?: string; revision?: number; error?: string };
        if (!response.ok || !result.id || !result.revision) {
          throw new Error(result.error ?? "Draft could not be saved.");
        }

        const firstSave = !campaignId;
        setCampaignId(result.id);
        setRevision(result.revision);
        if (firstSave) {
          const query = new URLSearchParams(window.location.search);
          query.set("profile", profileId);
          query.set("campaign", result.id);
          query.delete("new");
          router.replace("/studio/newsletters?" + query.toString(), { scroll: false });
        }

        if (editVersion.current === version) {
          setDirty(false);
          setSaveState("saved");
        } else {
          setSaveState("dirty");
          retryAfterSave = true;
        }
      } catch {
        retryAfterSave = editVersion.current !== version;
        setSaveState(retryAfterSave ? "dirty" : "error");
      } finally {
        saving.current = false;
        if (retryAfterSave) setSaveTick((current) => current + 1);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [dirty, saveTick, profileId, campaignId, revision, title, subject, preheader, serializedBlocks, blocks, router]);

  function updateBlock(index: number, patch: Partial<NewsletterBlock>) {
    setBlocks((current) => current.map((block, position) =>
      position === index ? ({ ...block, ...patch } as NewsletterBlock) : block
    ));
    markChanged();
  }

  function moveBlock(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    markChanged();
  }

  function retrySave() {
    setDirty(true);
    setSaveState("dirty");
    setSaveTick((current) => current + 1);
  }

  return (
    <div className="newsletter-editor-form">
      <div className="newsletter-editor-fields">
        <label>Campaign name
          <input maxLength={100} value={title} onChange={(event) => { setTitle(event.target.value); markChanged(); }} />
        </label>
        <label>Email subject
          <input maxLength={120} value={subject} onChange={(event) => { setSubject(event.target.value); markChanged(); }} />
        </label>
        <label>Preheader
          <input maxLength={180} value={preheader} onChange={(event) => { setPreheader(event.target.value); markChanged(); }}
            placeholder="A short preview shown in the inbox" />
        </label>
        <label>Start from a template
          <select defaultValue="" onChange={(event) => {
            if (event.target.value) {
              setBlocks(makeTemplate(event.target.value));
              markChanged();
              event.target.value = "";
            }
          }}>
            <option value="">Choose a layout…</option>
            <option value="minimal">Minimal</option>
            <option value="creator">Creator update</option>
            <option value="professional">Professional</option>
            <option value="premium">Premium editorial</option>
          </select>
        </label>
      </div>

      <div className="newsletter-editor-layout">
        <div className="newsletter-block-editor">
          <div className="newsletter-section-heading">
            <div>
              <h3>Email content</h3>
              <p>Use the arrow controls or drag blocks to change their order. HTTPS links and images only.</p>
            </div>
          </div>
          <div className="newsletter-add-tools">
            {(["heading", "paragraph", "quote", "image", "button", "divider", "spacer"] as const).map((type) => (
              <button key={type} type="button" className="newsletter-add-button" disabled={blocks.length >= 40}
                onClick={() => { setBlocks((current) => [...current, makeBlock(type)].slice(0, 40)); markChanged(); }}>
                + {type}
              </button>
            ))}
          </div>
          <div className="newsletter-block-list">
            {blocks.map((block, index) => (
              <article
                className="newsletter-block-card"
                key={block.id}
                draggable
                onDragStart={(event) => event.dataTransfer.setData("text/plain", String(index))}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const from = Number(event.dataTransfer.getData("text/plain"));
                  if (!Number.isInteger(from) || from < 0 || from >= blocks.length || from === index) return;
                  setBlocks((current) => {
                    const next = [...current];
                    const [moved] = next.splice(from, 1);
                    next.splice(index, 0, moved);
                    return next;
                  });
                  markChanged();
                }}
              >
                <div className="newsletter-block-toolbar">
                  <strong>{block.type}</strong>
                  <div>
                    <button type="button" onClick={() => moveBlock(index, -1)} disabled={index === 0} aria-label="Move block up">↑</button>
                    <button type="button" onClick={() => moveBlock(index, 1)} disabled={index === blocks.length - 1} aria-label="Move block down">↓</button>
                    <button type="button" onClick={() => { setBlocks((current) => current.filter((_, i) => i !== index)); markChanged(); }}>Remove</button>
                  </div>
                </div>

                {(block.type === "heading" || block.type === "paragraph" || block.type === "quote") && (
                  <label>Text
                    <textarea rows={block.type === "heading" ? 2 : 4} maxLength={block.type === "heading" ? 180 : 3000}
                      value={block.text} onChange={(event) => updateBlock(index, { text: event.target.value })} />
                  </label>
                )}
                {block.type === "quote" && (
                  <label>Attribution
                    <input maxLength={120} value={block.attribution ?? ""}
                      onChange={(event) => updateBlock(index, { attribution: event.target.value })} />
                  </label>
                )}
                {block.type === "image" && (
                  <>
                    <label>HTTPS image URL
                      <input type="url" value={block.url} onChange={(event) => updateBlock(index, { url: event.target.value })} />
                    </label>
                    <label>Alt text
                      <input maxLength={180} value={block.alt} onChange={(event) => updateBlock(index, { alt: event.target.value })} />
                    </label>
                  </>
                )}
                {block.type === "button" && (
                  <>
                    <label>Button label
                      <input maxLength={80} value={block.label} onChange={(event) => updateBlock(index, { label: event.target.value })} />
                    </label>
                    <label>HTTPS destination
                      <input type="url" value={block.url} onChange={(event) => updateBlock(index, { url: event.target.value })} />
                    </label>
                  </>
                )}
                {block.type === "spacer" && (
                  <label>Spacing
                    <select value={block.size} onChange={(event) => updateBlock(index, {
                      size: event.target.value as "small" | "medium" | "large",
                    })}>
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                    </select>
                  </label>
                )}
              </article>
            ))}
            {!blocks.length && <p className="newsletter-empty">Add a block to start your email.</p>}
          </div>
        </div>

        <aside className="newsletter-preview-wrap">
          <p className="newsletter-preview-label">LIVE PREVIEW</p>
          <div className="newsletter-preview">
            <p className="newsletter-preview-sender">SNOOZER NEWSLETTER</p>
            <h2>{title || "Your newsletter"}</h2>
            <p className="newsletter-preview-subject">{subject || "Email subject"}</p>
            {blocks.map((block) => (
              <div className={"newsletter-preview-block type-" + block.type} key={block.id}>
                {block.type === "heading" && <h3>{block.text}</h3>}
                {(block.type === "paragraph" || block.type === "quote") && <p>{block.text}</p>}
                {block.type === "quote" && block.attribution && <small>— {block.attribution}</small>}
                {block.type === "image" && <div className="newsletter-preview-image">{block.alt || "Newsletter image"}</div>}
                {block.type === "button" && <span className="newsletter-preview-button">{block.label}</span>}
                {block.type === "divider" && <hr />}
                {block.type === "spacer" && <div style={{
                  height: block.size === "small" ? 12 : block.size === "large" ? 40 : 24,
                }} />}
              </div>
            ))}
            <footer>You are receiving this because you subscribed to this creator. Unsubscribe</footer>
          </div>
        </aside>
      </div>

      <div className="newsletter-editor-footer">
        <span className={"newsletter-autosave " + saveState} role="status" aria-live="polite">
          {saveState === "saving" ? "Saving draft…" :
            saveState === "saved" ? "All changes saved" :
            saveState === "error" ? "Autosave failed. Retry to save your changes." :
            saveState === "dirty" ? "Unsaved changes…" : campaignId ? "Draft saved" : "Draft not saved yet"}
        </span>
        <button type="button" className="button primary" onClick={retrySave}>Save draft</button>
      </div>
    </div>
  );
}
