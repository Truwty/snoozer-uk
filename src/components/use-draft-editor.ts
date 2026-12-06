"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadSavedDraft, save } from "@/app/studio/actions";
import { initialState, type ActionState } from "@/lib/actions";
import { profileContent, type DraftProfile, type ProfileContent } from "@/lib/profile";
import { normalizeProfilePageLayout } from "@/lib/profile-layout";
import { rebaseProfileContent } from "@/lib/profile-save-rebase";
import { appendUndoSnapshot } from "@/lib/studio-undo-history";

type Edits = { revision: number; content: ProfileContent; removeAvatar: boolean };
type EditorState = {
  edits: Edits | null;
  past: ProfileContent[];
  future: ProfileContent[];
  historyRevision: number;
  lastEditAt: number;
  lastEditKey: string | null;
};

function emptyEditor(historyRevision: number): EditorState {
  return { edits: null, past: [], future: [], historyRevision, lastEditAt: 0, lastEditKey: null };
}

export function useDraftEditor(draft: DraftProfile) {
  const router = useRouter();
  const [confirmed, setConfirmed] = useState<DraftProfile>();
  const [editor, setEditor] = useState(() => emptyEditor(draft.revision));
  const editorRef = useRef(editor);
  const { edits } = editor;
  const [message, setMessage] = useState<ActionState>(initialState);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [conflicted, setConflicted] = useState(false);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const failed = useRef<Edits | null>(null);
  const saved = confirmed && confirmed.revision > draft.revision ? confirmed : draft;
  const savedRef = useRef(saved);
  const conflict = conflicted || Boolean(edits && edits.revision !== saved.revision);

  const historyCurrent = Boolean(edits) || editor.historyRevision === saved.revision;

  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  function edit(update: (current: Edits) => Edits, historyGroupKey?: string) {
    setEditor((current) => {
      const latest = savedRef.current;
      const state = current.edits || current.historyRevision === latest.revision ? current : emptyEditor(latest.revision);
      const previous = state.edits ?? { revision: latest.revision, content: latest, removeAvatar: false };
      const next = update(previous);
      if (next.content === previous.content) return { ...state, edits: next };
      const history = appendUndoSnapshot(state.past, previous.content, state.lastEditAt, state.lastEditKey, Date.now(), historyGroupKey ?? null);
      return { ...state, ...history, edits: next, future: [] };
    });
    setMessage(initialState);
  }

  function travel(direction: "undo" | "redo") {
    if (!historyCurrent) return;
    setEditor((current) => {
      const previous = current.edits ?? { revision: saved.revision, content: saved, removeAvatar: false };
      if (direction === "undo") {
        const content = current.past.at(-1);
        return content ? {
          ...current, edits: { ...previous, content }, past: current.past.slice(0, -1),
          future: [...current.future, previous.content], lastEditAt: 0, lastEditKey: null,
        } : current;
      }
      const content = current.future.at(-1);
      return content ? {
        ...current, edits: { ...previous, content }, past: [...current.past, previous.content],
        future: current.future.slice(0, -1), lastEditAt: 0, lastEditKey: null,
      } : current;
    });
    setMessage(initialState);
  }

  const commit = useCallback(async (intent: "draft" | "publish") => {
    if (busy.current || conflict) return;
    let baseSaved = saved;
    let snapshot = edits ?? { revision: saved.revision, content: saved, removeAvatar: false };
    let submittedEdits = snapshot;

    const parseContent = (value: ProfileContent, profile: DraftProfile) => profileContent.safeParse({
      ...value,
      pageLayout: normalizeProfilePageLayout(value.pageLayout, {
        ...value, gallery: profile.gallery,
      }),
    });

    let parsed = parseContent(snapshot.content, baseSaved);
    if (!parsed.success) {
      setMessage({ status: "error", message: parsed.error.issues[0].message });
      return;
    }

    busy.current = true;
    setPending(true);
    setMessage(initialState);
    try {
      let result = await save({
        profileId: baseSaved.profile_id,
        revision: snapshot.revision,
        intent,
        removeAvatar: snapshot.removeAvatar,
        content: parsed.data,
      });

      if (result.status === "error" && result.conflict) {
        // A background upload or another Studio tab may have advanced the
        // revision. Fetch the current draft, then reapply only non-overlapping
        // local changes. Never silently replace a concurrent edit to the same field.
        const latest = await loadSavedDraft(baseSaved.profile_id);
        if (!latest) throw new Error("Profile unavailable during save recovery.");

        const currentEdits = editorRef.current.edits ?? snapshot;
        const rebased = rebaseProfileContent(baseSaved, currentEdits.content, latest);
        const avatarConflict = currentEdits.removeAvatar && latest.avatar !== baseSaved.avatar;

        savedRef.current = latest;
        setConfirmed(latest);

        if (rebased.conflicts.length > 0 || avatarConflict) {
          failed.current = currentEdits;
          setConflicted(true);
          setMessage({
            status: "error",
            message: "Some of your edits overlap with newer saved changes. Your edits are safe; copy them or load the saved draft.",
          });
          return;
        }

        baseSaved = latest;
        snapshot = {
          ...currentEdits,
          revision: latest.revision,
          content: rebased.content,
        };
        submittedEdits = snapshot;
        parsed = parseContent(snapshot.content, latest);
        if (!parsed.success) {
          failed.current = snapshot;
          setMessage({ status: "error", message: parsed.error.issues[0].message });
          return;
        }

        setEditor((current) => ({
          ...current,
          historyRevision: latest.revision,
          edits: snapshot,
        }));
        setConflicted(false);
        failed.current = null;

        // Retry exactly once against the refreshed revision.
        result = await save({
          profileId: latest.profile_id,
          revision: latest.revision,
          intent,
          removeAvatar: snapshot.removeAvatar,
          content: parsed.data,
        });
      }

      if (result.status === "error") {
        failed.current = editorRef.current.edits ?? submittedEdits;
        if (result.conflict) {
          setConflicted(true);
          setMessage({
            status: "error",
            message: "The draft changed again while saving. Your edits are still here; copy them or load the saved draft.",
          });
        } else {
          setMessage(result);
        }
        return;
      }

      const nextSaved = {
        ...baseSaved, ...result.content, revision: result.revision,
        avatar: snapshot.removeAvatar ? null : baseSaved.avatar,
        published_revision: intent === "publish" ? result.revision : baseSaved.published_revision,
      };
      savedRef.current = nextSaved;
      setConfirmed(nextSaved);
      setLastSavedAt(Date.now());
      // Edits made during either request start from this write, never from a stale revision.
      setEditor((current) => ({
        ...current, historyRevision: result.revision,
        edits: current.edits && current.edits !== submittedEdits
          ? { ...current.edits, revision: result.revision, removeAvatar: snapshot.removeAvatar ? false : current.edits.removeAvatar }
          : null,
        lastEditAt: current.edits && current.edits !== submittedEdits ? current.lastEditAt : 0,
        lastEditKey: current.edits && current.edits !== submittedEdits ? current.lastEditKey : null,
      }));
      failed.current = null;
      setMessage({ status: "success", message: intent === "publish" ? "Your page is live." : "Draft saved." });
    } catch {
      failed.current = editorRef.current.edits ?? submittedEdits;
      setMessage({ status: "error", message: "Couldn’t confirm the save. Your edits are still here; try again or load the saved draft." });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, [conflict, edits, saved]);

  useEffect(() => {
    if (!edits || pending || conflict || edits.removeAvatar || failed.current === edits
      || !profileContent.safeParse(edits.content).success) return;
    const timer = window.setTimeout(() => void commit("draft"), 1000);
    return () => window.clearTimeout(timer);
  }, [commit, conflict, edits, pending]);

  useEffect(() => {
    if (!edits) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edits]);

  async function discardAndReload() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const latest = await loadSavedDraft(saved.profile_id);
      if (!latest) throw new Error("Profile unavailable.");
      savedRef.current = latest;
      setConfirmed(latest);
      setEditor((current) => current.edits === edits ? emptyEditor(latest.revision) : current);
      setConflicted(false);
      failed.current = null;
      setMessage({ status: "success", message: "Loaded your saved draft." });
      router.refresh();
    } catch {
      setMessage({ status: "error", message: "Couldn’t load the saved draft. Your edits are still here." });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const refreshSaved = useCallback(async () => {
    const latest = await loadSavedDraft(saved.profile_id);
    if (!latest) throw new Error("Profile unavailable after the upload.");
    savedRef.current = latest;
    setConfirmed(latest);
    setLastSavedAt(Date.now());
    setEditor((current) => current.edits
      ? { ...current, edits: { ...current.edits, revision: latest.revision } }
      : emptyEditor(latest.revision));
    setConflicted(false);
    failed.current = null;
    return latest;
  }, [saved.profile_id]);

  return {
    saved, edits, edit, pending, conflict, message, lastSavedAt, commit, discardAndReload, refreshSaved, travel,
    canUndo: historyCurrent && editor.past.length > 0,
    canRedo: historyCurrent && editor.future.length > 0,
  };
}
