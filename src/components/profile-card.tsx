"use client";

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { countdownDate, countdownTarget } from "@/lib/countdown";
import { Countdown } from "./countdown";
import { linkAccentColours } from "@/lib/link-accent";
import { socialProviderForUrl, type SocialProviderId } from "@/lib/social-providers";
import { normalizeProfilePageLayout, type ProfilePageLayoutItem } from "@/lib/profile-layout";
import { profileBackgroundImage, profileBackgroundVideoId, safeLink, safeProfileLink, type PublishedProfile } from "@/lib/profile";



import { ProfileEffectsLayer } from "./profile-effects";
import { defaultEffects } from "@/lib/profile-effects";
import { DiscordPresenceWidget } from "./discord-presence-widget";
import type { DiscordPresencePublic } from "@/lib/discord-presence";

import { SocialProviderIcon } from "./social-provider-icon";
import { profileAudioCanShuffle } from "@/lib/profile-audio";
import { canonicalProfileLinkDesignKey } from "@/lib/profile-designer";
import { InteractiveProfileWidgets } from "./interactive-profile-widgets";
import { AchievementBadgeList } from "./achievement-badges";
import type { PublicAchievement } from "@/lib/achievement-badges";
import type { PublicProfileCosmetic } from "@/lib/profile-cosmetics";
import type { ProfileWidgetKind } from "@/lib/profile-widgets";



type SocialLink = { label: string; url: string; index: number; providerId: SocialProviderId; providerLabel: string; iconImage?: string };

const audioFilePattern = /\.(?:mp3|m4a|ogg|wav|aac|flac)$/i;

function directAudioSource(value: string) {
  const internalPath = /^\/media\/audio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:mp3|m4a|ogg|wav|aac|flac)$/i;
  if (internalPath.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && audioFilePattern.test(url.pathname) ? url.toString() : null;
  } catch {
    return null;
  }
}

function audioMetadata(label: string, fallbackArtist: string) {
  const match = label.trim().match(/^(.+?)\s+[—–-]\s+(.+)$/);
  return match
    ? { title: match[1].trim(), artist: match[2].trim() }
    : { title: label.trim() || "Untitled track", artist: fallbackArtist };
}

function TypewriterBio({ value, active }: { value: string; active: boolean }) {
  const [visible, setVisible] = useState("");
  useEffect(() => {
    if (!active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const complete = window.setTimeout(() => setVisible(value), 0);
      return () => window.clearTimeout(complete);
    }
    let cursor = 0;
    const reset = window.setTimeout(() => setVisible(""), 0);
    const timer = window.setInterval(() => {
      cursor = Math.min(cursor + 1, value.length);
      setVisible(value.slice(0, cursor));
      if (cursor >= value.length) window.clearInterval(timer);
    }, 24);
    return () => {
      window.clearTimeout(reset);
      window.clearInterval(timer);
    };
  }, [value, active]);

  return <p className="profile-bio profile-bio--typewriter" aria-live="off">
    <span>{visible}</span>
    <span className="profile-typewriter-caret" aria-hidden="true" />
  </p>;
}

function shuffled(value: string) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(value, (character) => character === " " ? " " : alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
}

function ProfileNameText({ value, effect }: { value: string; effect: string }) {
  const [frameText, setFrameText] = useState({ value, text: value });
  useEffect(() => {
    if (effect !== "shuffle" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frames: number | undefined;
    let frame = 0;
    const cycle = window.setInterval(() => {
      frame = 0;
      if (frames !== undefined) window.clearInterval(frames);
      frames = window.setInterval(() => {
        frame += 1;
        setFrameText({ value, text: frame < 5 ? shuffled(value) : value });
        if (frame >= 5 && frames !== undefined) window.clearInterval(frames);
      }, 70);
    }, 6000);
    return () => {
      window.clearInterval(cycle);
      if (frames !== undefined) window.clearInterval(frames);
    };
  }, [effect, value]);

  const visible = effect === "shuffle" && frameText.value === value ? frameText.text : value;
  return <><span className={"profile-name-copy" + (effect === "none" ? "" : " profile-name-copy--" + effect)}
    style={{ "--profile-name-steps": String(Array.from(value).length) } as CSSProperties} aria-hidden="true">{visible}</span>
    <span className="sr-only">{value}</span></>;
}

function formatAudioTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return minutes + ":" + String(seconds).padStart(2, "0");
}

type ProfileAudioTrack = { src: string; title: string; artist: string; cover?: string };

function ProfileAudioPlayer({ tracks, cover, volume, audioRef }: {
  tracks: ProfileAudioTrack[];
  cover?: string;
  volume: number;
  audioRef: RefObject<HTMLAudioElement | null>;
}) {
  const [trackIndex, setTrackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [shuffleMessage, setShuffleMessage] = useState("");
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const resumeAfterChange = useRef(false);
  const autoplayAttempted = useRef(false);
  const track = tracks[trackIndex] ?? tracks[0];
  const artwork = track.cover ?? cover;

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [audioRef, volume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    audio.load();
    setPosition(0);
    setDuration(0);

    const shouldStart = !autoplayAttempted.current || resumeAfterChange.current;
    autoplayAttempted.current = true;
    resumeAfterChange.current = false;
    if (shouldStart) {
      void audio.play().then(() => {
        setAutoplayBlocked(false);
      }).catch(() => {
        setPlaying(false);
        setAutoplayBlocked(true);
      });
    }
  }, [audioRef, trackIndex]);

  function changeTrack(next: number, resume = playing) {
    if (tracks.length < 2) return;
    resumeAfterChange.current = resume;
    setTrackIndex((next + tracks.length) % tracks.length);
  }

  function nextTrack(resume = true) {
    if (tracks.length < 2) return;
    const next = shuffle
      ? (() => {
          const choices = tracks.map((_, index) => index).filter((index) => index !== trackIndex);
          return choices[Math.floor(Math.random() * choices.length)] ?? trackIndex;
        })()
      : trackIndex + 1;
    changeTrack(next, resume);
  }

  function previousTrack() {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setPosition(0);
      return;
    }
    changeTrack(trackIndex - 1, playing);
  }

  useEffect(() => {
    if (!shuffleMessage) return;
    const timeout = window.setTimeout(() => setShuffleMessage(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [shuffleMessage]);

  function toggleShuffle() {
    if (!profileAudioCanShuffle(tracks.length)) {
      setShuffleMessage("You need at least 2 audios to shuffle.");
      return;
    }
    setShuffle((value) => !value);
    setShuffleMessage("");
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setAutoplayBlocked(false);
      } catch {
        setPlaying(false);
        setAutoplayBlocked(true);
      }
    } else audio.pause();
  }

  return <section className="profile-audio-player" aria-label="Profile music player" data-playing={playing ? "true" : "false"}>
    {shuffleMessage && <p className="profile-audio-shuffle-alert" role="alert">{shuffleMessage}</p>}
    <audio ref={audioRef} src={track.src} preload="auto" autoPlay
      onPlay={() => { setPlaying(true); setAutoplayBlocked(false); }}
      onPause={() => setPlaying(false)}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
      onLoadedMetadata={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
      onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
      onEnded={() => {
        if (tracks.length > 1) nextTrack(true);
        else { setPlaying(false); setPosition(0); }
      }} />
    <div className="profile-audio-main">
      {artwork
        // Uploaded artwork is already a same-origin, resized profile asset.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="profile-audio-cover" src={artwork} alt={"Cover artwork for " + track.title + " by " + track.artist} width={68} height={68} loading="lazy" decoding="async" />
        : <span className="profile-audio-cover profile-audio-cover--fallback" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
            </svg>
          </span>}
      <div className="profile-audio-details">
        <span className="profile-audio-kicker">NOW PLAYING</span>
        <strong title={track.title}>{track.title}</strong>
        <span title={track.artist}>{track.artist}</span>
        {autoplayBlocked && <span className="profile-audio-status" role="status">Tap play to start the music</span>}
      </div>
    </div>
    <div className="profile-audio-transport" aria-label="Music controls">
      <button className="profile-audio-step" type="button" onClick={previousTrack} disabled={tracks.length < 2}
        aria-label="Previous track" title="Previous track">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 5v14M19 6 8 12l11 6V6Z" /></svg>
      </button>
      <button className="profile-audio-toggle" type="button" onClick={() => void togglePlayback()}
        aria-label={playing ? "Pause music" : "Play music"} title={playing ? "Pause" : "Play"}>
        {playing
          ? <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z" /></svg>
          : <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" /></svg>}
      </button>
      <button className="profile-audio-step" type="button" onClick={() => nextTrack()} disabled={tracks.length < 2}
        aria-label="Next track" title="Next track">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 5v14M5 6l11 6-11 6V6Z" /></svg>
      </button>
      <button className={"profile-audio-step profile-audio-shuffle" + (shuffle ? " is-active" : "")}
        type="button" onClick={toggleShuffle} aria-pressed={shuffle}
        aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"} title="Shuffle">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m16 3 4 4-4 4M4 7h2.5a4 4 0 0 1 3.2 1.6l4.6 6.8a4 4 0 0 0 3.2 1.6H20M16 17l4 4-4-4M4 17h2.5a4 4 0 0 0 2.1-.6" />
        </svg>
      </button>
    </div>
    <div className="profile-audio-timeline">
      <span className="profile-audio-time" aria-live="off">{formatAudioTime(position)}</span>
      <input className="profile-audio-progress" type="range" min={0} max={Math.max(duration, 1)}
        step={0.1} value={Math.min(position, duration || 0)} disabled={!duration}
        aria-label="Track progress"
        onChange={(event) => {
          if (audioRef.current) {
            audioRef.current.currentTime = Number(event.currentTarget.value);
            setPosition(audioRef.current.currentTime);
          }
        }} />
      <span className="profile-audio-time" aria-live="off">{formatAudioTime(duration)}</span>
    </div>
    {tracks.length > 1 && <span className="profile-audio-track-count">{trackIndex + 1} / {tracks.length} tracks</span>}
  </section>;
}

function LayoutBlock({
  item, position, total, preview, onMove, onSelect, selected = false, children, entrance, entranceStyle,
  widgetWidth, widgetAlign,
}: {
  item: ProfilePageLayoutItem;
  position: number;
  total: number;
  preview: boolean;
  onMove?: (from: number, to: number) => void;
  onSelect?: (item: ProfilePageLayoutItem) => void;
  selected?: boolean;
  children: ReactNode;
  entrance?: string;
  entranceStyle?: CSSProperties;
  widgetWidth?: "full" | "half" | "third";
  widgetAlign?: "left" | "center" | "right";
}) {
  const widgetLabels: Record<ProfileWidgetKind, string> = {
    guestbook: "Guestbook", testimonials: "Testimonials", poll: "Poll", faq: "FAQ",
    tabs: "Tabbed content", updates: "Creator updates", availability: "Availability",
    reactions: "Profile reactions", events: "Events & schedule", progress: "Project progress",
    timeline: "Milestone timeline", team: "Team and credits",
  };
  const label = item.type === "section" ? `Section ${item.index + 1}`
    : item.type === "block" ? "Content block"
    : item.type === "widget" ? widgetLabels[item.kind] + " widget"
    : item.type === "links" ? "Social links" : item.type === "widgets" ? "Widget layout marker" : "Gallery";
  const touchDrag = useRef<{ pointerId: number; from: number; x: number; y: number; active: boolean } | null>(null);

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!preview || !onMove || event.pointerType === "mouse" || !event.isPrimary || touchDrag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    touchDrag.current = { pointerId: event.pointerId, from: position, x: event.clientX, y: event.clientY, active: false };
  }

  function pointerMove(event: PointerEvent<HTMLButtonElement>) {
    const active = touchDrag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (!active.active && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 7) return;
    active.active = true;
    document.querySelectorAll<HTMLElement>(".profile-layout-block[data-drop-target]")
      .forEach((node) => delete node.dataset.dropTarget);
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".profile-layout-block");
    if (target) target.dataset.dropTarget = "true";
  }

  function pointerFinish(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const active = touchDrag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    touchDrag.current = null;
    document.querySelectorAll<HTMLElement>(".profile-layout-block[data-drop-target]")
      .forEach((node) => delete node.dataset.dropTarget);
    if (!commit || !active.active || !onMove) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".profile-layout-block");
    const destination = Number(target?.dataset.layoutPosition);
    if (Number.isInteger(destination)) onMove(active.from, destination);
  }

  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (!preview || !onMove || !Array.from(event.dataTransfer.types).includes("application/x-snoozer-layout-item")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    event.currentTarget.dataset.dropTarget = "true";
  }

  function onDragLeave(event: DragEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    delete event.currentTarget.dataset.dropTarget;
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    const raw = event.dataTransfer.getData("application/x-snoozer-layout-item");
    if (!raw || !onMove) return;
    event.preventDefault();
    event.stopPropagation();
    delete event.currentTarget.dataset.dropTarget;
    const from = Number(raw);
    if (Number.isInteger(from)) onMove(from, position);
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (!preview || !onSelect) return;
    if (event.target instanceof Element && event.target.closest("a,button,input,textarea,select,summary,label")) return;
    onSelect(item);
  }

  return <div className={"profile-layout-block" + (selected ? " is-editor-selected" : "")}
    data-editor-selected={preview && selected ? "true" : undefined}
    data-layout-type={item.type} data-layout-position={position}
    data-layout-widget-kind={item.type === "widget" ? item.kind : undefined}
    data-widget-width={widgetWidth} data-widget-align={widgetAlign}
    data-arrive={entrance} style={entranceStyle}
    data-section-index={item.type === "section" ? item.index : undefined}
    data-block-id={item.type === "block" ? item.id : undefined}
    onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} onClick={onClick}>
    {preview && onMove && <div className="profile-layout-controls">
      <button type="button" className="profile-layout-drag-handle" draggable
        aria-label={`Drag ${label} to change its position`}
        onPointerDown={pointerDown} onPointerMove={pointerMove}
        onPointerUp={(event) => pointerFinish(event, true)}
        onPointerCancel={(event) => pointerFinish(event, false)}
        onLostPointerCapture={(event) => pointerFinish(event, false)}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("application/x-snoozer-layout-item", String(position));
        }}
        onDragEnd={() => {
          document.querySelectorAll<HTMLElement>(".profile-layout-block[data-drop-target]")
            .forEach((node) => delete node.dataset.dropTarget);
        }}>
        <span aria-hidden="true">⠿</span>
      </button>
      <button type="button" className="profile-layout-move-button" disabled={position === 0}
        aria-label={`Move ${label} up`} onClick={() => onMove(position, position - 1)}>↑</button>
      <button type="button" className="profile-layout-move-button" disabled={position === total - 1}
        aria-label={`Move ${label} down`} onClick={() => onMove(position, position + 1)}>↓</button>
    </div>}
    {children}
  </div>;
}

export function ProfileCard({ profile, avatarSrc, galleryBase, preview = false, previewLabel = "Page preview", discordPresence = null, discordPresenceRetry = false, reportBaseUrl, onMoveLayoutItem, onSelectLayoutItem, selectedLayoutKey, entryExperience = false, achievements = [], cosmetics = [] }: {
  profile: PublishedProfile;
  avatarSrc?: string;
  galleryBase?: string;
  preview?: boolean;
  previewLabel?: string;
  discordPresence?: DiscordPresencePublic | null;
  discordPresenceRetry?: boolean;
  reportBaseUrl?: string;
  onMoveLayoutItem?: (from: number, to: number) => void;
  onSelectLayoutItem?: (item: ProfilePageLayoutItem) => void;
  selectedLayoutKey?: string;
  entryExperience?: boolean;
  achievements?: PublicAchievement[];
  cosmetics?: PublicProfileCosmetic[];
}) {
  const [entered, setEntered] = useState(!entryExperience);
  const entryDetailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!entryExperience) return;
    const details = entryDetailsRef.current;
    if (!details) return;

    // Read a disclosure that opened before hydration, then observe native
    // toggles that happen after this effect has attached.
    const syncEntryFromNativeDisclosure = () => {
      if (details.open) setEntered(true);
    };
    syncEntryFromNativeDisclosure();
    details.addEventListener("toggle", syncEntryFromNativeDisclosure);
    return () => details.removeEventListener("toggle", syncEntryFromNativeDisclosure);
  }, [entryExperience]);
  const [musicVolume, setMusicVolume] = useState(0.72);
  const [musicMuted, setMusicMuted] = useState(false);
  const profileAudioRef = useRef<HTMLAudioElement>(null);
  const cosmeticSlugs = [...new Set(cosmetics.map((cosmetic) => cosmetic.slug))];
  const effects = profile.appearance.effects ?? defaultEffects;
  const layout = normalizeProfilePageLayout(profile.pageLayout, profile);
  // The legacy group marker is persisted for old save clients but is not a
  // visible canvas item and must never consume a drag/drop position.
  const visibleLayoutIndices = layout.items
    .map((item, index) => item.type === "widgets" ? -1 : index)
    .filter((index) => index >= 0);
  // The viewport canvas reserves two of its twelve grid cells for the
  // central identity panel. Any additional rows are calculated up front so
  // every published item remains inside the same fixed-height canvas.
  const profileCanvasHasLinks = visibleLayoutIndices.some((index) => layout.items[index]?.type === "links");
  const profileCanvasRows = Math.max(3, Math.ceil((visibleLayoutIndices.length + 2 + (profileCanvasHasLinks ? 3 : 0)) / 4));
  const profileCanvasMode = visibleLayoutIndices.length <= 6 && !profileCanvasHasLinks ? "sketch" : "dense";
  const frame: NonNullable<PublishedProfile["appearance"]["avatarFrame"]> = profile.appearance.avatarFrame ?? { style: "none" };
  const backgroundAdjustments: NonNullable<PublishedProfile["appearance"]["backgroundAdjustments"]> = profile.appearance.backgroundAdjustments ?? {};
  const entranceAnimations = profile.appearance.entranceAnimations;
  const arrival = (element: "avatar" | "username" | "bio" | "socials" | "links" | "sections" | "blocks" | "widgets") =>
    entranceAnimations?.enabled ? entranceAnimations.elements?.[element] ?? "none" : "none";
  const arrivalStyle = (position = 0): CSSProperties => ({
    "--profile-entrance-duration": String(entranceAnimations?.duration ?? 700) + "ms",
    "--profile-entrance-delay": String((entranceAnimations?.delay ?? 0) + (entranceAnimations?.stagger ?? 0) * position) + "ms",
    "--profile-entrance-easing": entranceAnimations?.easing === "spring"
      ? "cubic-bezier(.2,1.4,.4,1)" : entranceAnimations?.easing ?? "ease-out",
  } as CSSProperties);
  const getDesignerLink = (url: string) => profile.appearance.linkDesign?.find((item) =>
    canonicalProfileLinkDesignKey(item.url) === canonicalProfileLinkDesignKey(url));
  const designerLinkStyle = (url: string): CSSProperties | undefined => {
    const design = getDesignerLink(url);
    if (!design) return undefined;
    return {
      "--profile-link-background": design.background ?? "var(--link-background, var(--chip))",
      "--profile-link-foreground": design.foreground ?? "var(--link-foreground, var(--text))",
      "--profile-link-border": design.borderColor ?? "var(--detail)",
      "--profile-link-border-width": String(design.borderWidth ?? 1) + "px",
      "--profile-link-shadow": design.shadow ? "0 8px 26px #0005" : "none",
    } as CSSProperties;
  };
  const linkColours = linkAccentColours(profile.appearance.accent);
  const linkStyle = linkColours ? {
    "--link-background": linkColours.background,
    "--link-foreground": linkColours.foreground,
  } as CSSProperties : undefined;
  const background = profileBackgroundImage(profile);
  const backgroundImage = background && galleryBase
    ? `url("${galleryBase}/${encodeURIComponent(background.id)}")`
    : undefined;
  const backgroundVideoId = profileBackgroundVideoId(profile);
  const backgroundVideoSrc = backgroundVideoId
    ? `${preview ? "/studio/background-video" : "/media/background-video"}/${encodeURIComponent(backgroundVideoId)}`
    : undefined;
  const backgroundStyle = backgroundImage
    ? { "--profile-background-image": backgroundImage }
    : {};
  const cursorImage = profile.appearance.customCursorImage
    ? profile.gallery.find((image) => image.id === profile.appearance.customCursorImage)
    : undefined;
  const customCursor = cursorImage && galleryBase
    ? `url("${galleryBase}/${encodeURIComponent(cursorImage.id)}") 16 16, auto`
    : undefined;
  const colors = profile.appearance.colors;
  const fontFamilies = {
    system: "system-ui, sans-serif",
    sans: "Arial, Helvetica, sans-serif",
    serif: "Georgia, serif",
    mono: "ui-monospace, SFMono-Regular, monospace",
  } as const;
  const adjustedFit = backgroundAdjustments.fit ?? "cover";
  const adjustedZoom = backgroundAdjustments.zoom ?? 100;
  const backgroundSize = adjustedFit === "fill" ? "100% 100%"
    : adjustedFit === "contain" ? String(adjustedZoom) + "% auto"
    : adjustedZoom === 100 ? "cover" : String(adjustedZoom) + "% auto";
  const appearanceStyle = {
    ...backgroundStyle,
    "--profile-custom-cursor": customCursor ?? "auto",
    "--designer-bg-size": backgroundSize,
    "--designer-bg-video-zoom": String(adjustedZoom / 100),
    "--designer-bg-fit": adjustedFit,
    "--designer-bg-position-x": String(50 + (backgroundAdjustments.positionX ?? 0) / 2) + "%",
    "--designer-bg-position-y": String(50 + (backgroundAdjustments.positionY ?? 0) / 2) + "%",
    "--designer-bg-brightness": String((backgroundAdjustments.brightness ?? 100) / 100),
    "--designer-bg-contrast": String((backgroundAdjustments.contrast ?? 100) / 100),
    "--designer-bg-saturation": String((backgroundAdjustments.saturation ?? 100) / 100),
    "--designer-bg-blur": String(backgroundAdjustments.blur ?? 0) + "px",
    "--designer-bg-overlay-color": backgroundAdjustments.overlayColor ?? "#000000",
    "--designer-bg-overlay-opacity": String((backgroundAdjustments.overlayOpacity ?? 0) / 100),
    "--avatar-frame-color": frame.color ?? "var(--detail)",
    "--avatar-frame-secondary": frame.secondaryColor ?? "var(--wash)",
    "--avatar-frame-width": String(frame.width ?? 3) + "px",
    "--avatar-frame-glow": String((frame.glow ?? 35) / 100),
    ...(colors?.background ? { "--profile-base-page": colors.background } : {}),
    ...(colors?.text ? { "--text": colors.text } : {}),
    ...(colors?.accent ? { "--detail": colors.accent } : {}),
    ...(colors?.effect ? { "--wash": colors.effect } : {}),
    "--profile-icon-color": colors?.icon ?? "var(--text)",
    "--profile-opacity": (profile.appearance.opacity ?? 100) + "%",
    "--profile-blur": (profile.appearance.blur ?? 0) + "px",
    "--profile-font": fontFamilies[profile.appearance.font ?? "system"],
    "--profile-gradient-start": colors?.gradientStart ?? "#493c96",
    "--profile-gradient-end": colors?.gradientEnd ?? "#137f83",
  } as unknown as CSSProperties;
  const discordBadge = !preview && (discordPresence !== null || discordPresenceRetry)
    ? <DiscordPresenceWidget key={profile.username} username={profile.username} initialPresence={discordPresence} />
    : null;
  const nameTextEffect = effects.enabled ? effects.text : "none";
  const nameContent = <><ProfileNameText value={profile.display_name} effect={nameTextEffect}/>{discordBadge}</>;

  const identity = <>
    <span className="profile-avatar-frame" data-frame={frame.style} data-frame-motion={frame.motion ?? "none"}
      data-arrive={arrival("avatar")} style={arrivalStyle()}>
      {avatarSrc
        // The server route serves an already resized raster.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="avatar" alt={"Profile picture of " + profile.display_name + " (@" + profile.username + ")"} width={88} height={88} src={avatarSrc} decoding="async" fetchPriority="high" />
        : <div className="avatar avatar-fallback" aria-hidden="true">{Array.from(profile.display_name)[0]?.toUpperCase()}</div>}
    </span>
    {!entryExperience && <p className="profile-handle">@{profile.username}</p>}
    {preview
      ? <h2 className="profile-name-heading" data-arrive={arrival("username")} style={arrivalStyle(1)}>{nameContent}</h2>
      : <h1 className="profile-name-heading" data-arrive={arrival("username")} style={arrivalStyle(1)}>{nameContent}</h1>}
    {entryExperience && <p className="profile-handle">@{profile.username}</p>}
    {!preview && achievements.length > 0 && <AchievementBadgeList achievements={achievements} />}
    {profile.appearance.showLocation && profile.appearance.location && <p className="profile-location"><span aria-hidden="true">⌖</span>{profile.appearance.location}</p>}
    {profile.bio && (entryExperience
      ? <div data-arrive={arrival("bio")} style={arrivalStyle(2)}><TypewriterBio value={profile.bio} active={entered} /></div>
      : <p className="profile-bio" data-arrive={arrival("bio")} style={arrivalStyle(2)}>{profile.bio}</p>)}
  </>;

  const profileAudioTracks = entryExperience ? profile.links.flatMap((item, index) => {
    if (item.hidden || !safeProfileLink(item.url)) return [];
    const src = directAudioSource(item.url);
    if (!src) return [];
    const info = audioMetadata(item.label, profile.display_name);
    const artwork = item.audioCoverImage ? profile.gallery.find((image) => image.id === item.audioCoverImage) : undefined;
    const trackCover = artwork && galleryBase
      ? galleryBase + "/" + encodeURIComponent(artwork.id)
      : undefined;
    return [{ src, title: info.title, artist: info.artist, cover: trackCover, sourceIndex: index }];
  }) : [];
  const audioIndexes = new Set(profileAudioTracks.map((track) => track.sourceIndex));
  const publicAudioTracks = profileAudioTracks.map(({ src, title, artist, cover }) => ({ src, title, artist, cover }));
  const profileMusicCover = profile.gallery[0] && galleryBase
    ? galleryBase + "/" + profile.gallery[0].id
    : avatarSrc;
  const musicPlayer = profileAudioTracks.length > 0
    ? <ProfileAudioPlayer tracks={publicAudioTracks} cover={profileMusicCover}
      volume={musicMuted ? 0 : musicVolume} audioRef={profileAudioRef} />
    : null;
  const hasNativeAudio = profileAudioTracks.length > 0;

  function renderSection(index: number) {
    const section = profile.sections[index];
    if (!section || section.hidden || !section.heading.trim()) return null;
    const target = section.kind === "countdown" ? countdownTarget(section.target ?? "") : null;
    if (section.kind === "quote") return <figure className="profile-text-section profile-quote">
      <blockquote><p>{section.body}</p></blockquote>
      <figcaption>{section.heading}</figcaption>
    </figure>;
    return <section className={"profile-text-section" + (section.kind === "callout" ? " profile-callout" : section.kind === "project" ? " profile-project" : "")}>
      {preview ? <h3>{section.heading}</h3> : <h2>{section.heading}</h2>}
      <p>{section.body}</p>
      {section.kind === "project" && section.target && safeLink(section.target) && <a className="project-link" href={section.target} rel="ugc nofollow noreferrer">Explore {section.heading} <span aria-hidden="true">↗</span></a>}
      {section.kind === "countdown" && <div className="countdown">
        {target ? <><p><time dateTime={target.toISOString()}>{countdownDate(target)}</time></p><Countdown key={section.target} target={target.valueOf()} /></> : <p>Choose a target time to preview the countdown.</p>}
      </div>}
    </section>;
  }

  function renderLinks() {
    const valid = profile.links.map((item, index) => ({ ...item, index }))
      .filter(({ url, hidden }) => safeProfileLink(url) && !hidden);

    const social: SocialLink[] = valid.flatMap((item) => {
      if (item.mode === "text" || audioIndexes.has(item.index)) return [];
      const provider = socialProviderForUrl(item.url);
      const customIcon = item.iconImage && profile.gallery.some((image) => image.id === item.iconImage);
      if (!provider && !customIcon) return [];
      return [{
        label: item.label,
        url: item.url,
        index: item.index,
        providerId: provider?.id ?? "website",
        providerLabel: provider?.label ?? "Website",
        ...(customIcon ? { iconImage: item.iconImage } : {}),
      }];
    });
    const iconIndexes = new Set(social.map((item) => item.index));
    const textLinks = valid.filter((item) => !audioIndexes.has(item.index) && (item.mode === "text" || !iconIndexes.has(item.index)));
    return <>
      {social.length > 0 && <nav className="profile-social-links" aria-label="Social profiles" data-arrive={arrival("socials")} style={arrivalStyle(3)}>
        {social.map(({ label, url, index, providerId, providerLabel, iconImage }) => {
          const image = iconImage ? profile.gallery.find((item) => item.id === iconImage) : undefined;
          const imageSrc = image && galleryBase ? galleryBase + "/" + encodeURIComponent(image.id) : undefined;
          const customDesign = getDesignerLink(url);
          return <a key={url + index} className="profile-social-link" href={url}
            rel="ugc nofollow noreferrer" title={`${label} · ${providerLabel}`} aria-label={`${label} · ${providerLabel}`}
            data-link-style={customDesign?.style} data-link-shape={customDesign?.shape ?? "soft"}
            data-link-hover={customDesign?.hover ?? "none"} style={designerLinkStyle(url)}
            data-custom-design={customDesign ? "true" : undefined}
            data-analytics-profile={preview ? undefined : profile.username}
            data-analytics-position={preview ? undefined : index + 1}>
            {imageSrc
              // Uploaded image assets are processed and served through the published profile media route.
              // eslint-disable-next-line @next/next/no-img-element
              ? <img className="profile-social-custom-icon" src={imageSrc} alt={providerLabel + " icon for " + label} width={26} height={26} loading="lazy" decoding="async"/>
              : <span aria-hidden="true" className="profile-social-mark"><SocialProviderIcon providerId={providerId} /></span>}
          </a>;
        })}
      </nav>}
      {textLinks.length > 0 && <ul className="profile-links profile-text-links" style={linkStyle}>
        {textLinks.map(({ label, url, index }) => <li key={url + "-" + index}>
          <a href={url} rel="ugc nofollow noreferrer"
            data-link-style={getDesignerLink(url)?.style}
            data-link-shape={getDesignerLink(url)?.shape ?? "soft"}
            data-link-hover={getDesignerLink(url)?.hover ?? "none"}
            data-custom-design={getDesignerLink(url) ? "true" : undefined}
            style={designerLinkStyle(url)}
            data-analytics-profile={preview ? undefined : profile.username}
            data-analytics-position={preview ? undefined : index + 1}>{label} <span aria-hidden="true">↗</span></a>
        </li>)}
      </ul>}
    </>;
  }

  function renderBlock(id: string) {
    const block = profile.blocks.find((item) => item.id === id && !item.hidden);
    if (!block) return null;
    const className = "profile-content-block profile-block-" + block.type;
    const common = { className, "data-width": block.width, "data-align": block.align, "data-variant": block.variant };

    if (block.type === "heading") return <section {...common}>
      {block.level === "h3" ? <h3>{block.text}</h3> : <h2>{block.text}</h2>}
    </section>;
    if (block.type === "about") return <section {...common}>
      {preview ? <h3>{block.heading}</h3> : <h2>{block.heading}</h2>}
      <p>{block.body}</p>
    </section>;
    if (block.type === "callout") return <section {...common} data-tone={block.tone}>
      {preview ? <h3>{block.heading}</h3> : <h2>{block.heading}</h2>}
      <p>{block.body}</p>
    </section>;
    if (block.type === "quote") return <figure {...common}>
      <blockquote><p>{block.quote}</p></blockquote>
      {block.attribution && <figcaption>{block.attribution}</figcaption>}
    </figure>;
    if (block.type === "project") return <article {...common}>
      <h3>{block.title}</h3><p>{block.description}</p>
      {safeLink(block.url) && <a className="profile-block-action" href={block.url} rel="ugc nofollow noreferrer">{block.buttonLabel} <span aria-hidden="true">↗</span></a>}
    </article>;
    if (block.type === "skills") return <section {...common}>
      {preview ? <h3>{block.heading}</h3> : <h2>{block.heading}</h2>}
      <ul className="profile-skill-list">{block.items.map((skill, index) => <li key={index}>{skill}</li>)}</ul>
    </section>;
    if (block.type === "cta") return <section {...common}>
      <h3>{block.heading}</h3><p>{block.body}</p>
      {safeLink(block.url) && <a className="profile-block-action" href={block.url} rel="ugc nofollow noreferrer">{block.label} <span aria-hidden="true">↗</span></a>}
    </section>;
    if (block.type === "divider") return <div {...common} aria-hidden="true"><hr data-divider-style={block.style}/></div>;
    if (block.type === "countdown") {
      const target = countdownTarget(block.target);
      return <section {...common}>
        <h3>{block.heading}</h3>
        {target && <><p><time dateTime={target.toISOString()}>{countdownDate(target)}</time></p><Countdown key={block.target} target={target.valueOf()}/></>}
      </section>;
    }
    return <section {...common}>
      {preview ? <h3>{block.heading}</h3> : <h2>{block.heading}</h2>}
      <dl className="profile-stats-grid">{block.items.map((item, index) => <div key={index}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
    </section>;
  }

  function renderWidgets(onlyKind?: ProfileWidgetKind) {
    return <InteractiveProfileWidgets widgets={profile.widgets} username={profile.username} preview={preview}
      reportBaseUrl={reportBaseUrl} hideGuestbook={entryExperience && !entered} onlyKind={onlyKind} />;
  }


  function moveVisibleLayoutItem(from: number, to: number) {
    if (!onMoveLayoutItem || from < 0 || to < 0
      || from >= visibleLayoutIndices.length || to >= visibleLayoutIndices.length || from === to) return;
    onMoveLayoutItem(visibleLayoutIndices[from], visibleLayoutIndices[to]);
  }

  function renderItem(item: ProfilePageLayoutItem, position: number, total: number) {
    let child: ReactNode;
    if (item.type === "section") child = renderSection(item.index);
    else if (item.type === "block") child = renderBlock(item.id);
    else if (item.type === "links") child = renderLinks();
    else if (item.type === "widget") child = renderWidgets(item.kind);
    // "widgets" is a non-visual compatibility marker retained for older
    // database validators. Every real widget now has its own layout item.
    else child = null;
    if (!child) return null;
    const target = item.type === "section" ? "sections" : item.type === "block" ? "blocks"
      : item.type === "widgets" || item.type === "widget" ? "widgets" : "links";
    const itemKey = item.type === "section" ? "section:" + item.index
      : item.type === "block" ? "block:" + item.id
      : item.type === "widget" ? "widget:" + item.kind : item.type;
    return <LayoutBlock key={itemKey}
      item={item} position={position} total={total} preview={preview}
      selected={preview && selectedLayoutKey === itemKey}
      onMove={preview && onMoveLayoutItem ? moveVisibleLayoutItem : undefined}
      onSelect={onSelectLayoutItem} entrance={arrival(target)} entranceStyle={arrivalStyle(position + 4)}
      widgetWidth={item.type === "widget" ? profile.widgets.layout.widths[item.kind] : undefined}
      widgetAlign={item.type === "widget" ? profile.widgets.layout.alignments[item.kind] : undefined}>{child}</LayoutBlock>;
  }

  function enterProfile(event: MouseEvent<HTMLElement>) {
    // Keep the native disclosure controlled by React. Preventing the browser's
    // default toggle avoids racing the controlled open prop during hydration.
    event.preventDefault();
    setEntered(true);
    const audio = profileAudioRef.current;
    if (audio) void audio.play().catch(() => undefined);
  }

  const profileCard = <section className={`profile-card theme-${profile.theme}${entryExperience ? " profile-card--bio-experience" : ""}`} aria-label={preview ? previewLabel : undefined}
    data-profile-username={profile.username}
    data-entrance={profile.appearance.entrance} data-layout={profile.appearance.layout} data-density={profile.appearance.density} data-corners={profile.appearance.corners}
    data-template-style={profile.appearance.templateStyle ?? "classic"}
    data-profile-cosmetics={cosmeticSlugs.length ? cosmeticSlugs.join(" ") : undefined}
    data-widget-preset={profile.widgets.layout.preset}
    data-widget-spacing={profile.widgets.layout.spacing}
    data-background-image={backgroundImage ? "true" : undefined}
    data-background-video={backgroundVideoSrc ? "true" : undefined}
    data-custom-cursor={customCursor ? "true" : undefined}
    data-gradient-enabled={profile.appearance.gradientEnabled ? "true" : undefined}
    data-swap-box-colors={profile.appearance.swapBoxColors ? "true" : undefined}
    data-monochrome-icons={profile.appearance.monochromeIcons ? "true" : undefined}
    data-animated-title={profile.appearance.animatedTitle ? "true" : undefined}
    data-username-glow={profile.appearance.usernameGlow ? "true" : undefined}
    data-social-glow={profile.appearance.socialGlow ? "true" : undefined}
    data-badge-glow={profile.appearance.badgeGlow ? "true" : undefined}
    style={appearanceStyle}
    data-effect-border={effects.enabled ? effects.border : "none"}
    data-effect-links={effects.enabled ? effects.links : "none"}
    data-effect-text={effects.enabled ? effects.text : "none"}
    data-effect-interaction={effects.enabled ? effects.interaction : "none"}
    data-effect-speed={effects.speed}>
    {preview && backgroundImage && <div className="profile-background-image-layer" aria-hidden="true" />}
    {preview && backgroundVideoSrc && <video className="profile-background-video profile-background-video--card" src={backgroundVideoSrc} muted autoPlay loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} />}
    {preview && backgroundVideoSrc && <div className="profile-background-overlay" aria-hidden="true" />}
    <ProfileEffectsLayer effects={effects} />
    {effects.enabled && !entryExperience && <label className="profile-effects-toggle">
      <input type="checkbox" aria-label="Disable profile effects" />
      <span className="effects-disable-text">Disable effects</span>
      <span className="effects-enable-text">Enable effects</span>
    </label>}
    <div className="profile-decoration" aria-hidden="true" />
    <div className="profile-inner">
      <div className="profile-layout profile-sections" role="group" aria-label="Profile content"
        data-layout-mode={profileCanvasMode}
        data-layout-item-count={visibleLayoutIndices.length}
        style={{ "--profile-layout-rows": String(profileCanvasRows) } as CSSProperties}>
        <header className="profile-identity">{identity}{musicPlayer}</header>
        {entryExperience && !entered ? renderLinks() : visibleLayoutIndices.map((layoutIndex, visibleIndex) =>
          renderItem(layout.items[layoutIndex], visibleIndex, visibleLayoutIndices.length))}
      </div>
    </div>
    </section>;

  return <>
    {!preview && backgroundImage && <div className="profile-page-background profile-page-background--image" aria-hidden="true" style={appearanceStyle} />}
    {!preview && backgroundVideoSrc && <div className="profile-page-background" aria-hidden="true" style={appearanceStyle}>
      <video className="profile-background-video profile-background-video--viewport" src={backgroundVideoSrc}
        muted autoPlay loop playsInline preload="auto" tabIndex={-1} />
    </div>}
    {entryExperience ? <details ref={entryDetailsRef} className="profile-entry-shell" open={entered ? true : undefined}>
      <summary className="profile-entry-overlay" role="button"
        onClick={enterProfile} aria-label={"click to enter... @" + profile.username}>
        <span>click to enter...</span>
        <small>@{profile.username}</small>
      </summary>
      {profileCard}
    </details> : profileCard}
    {entryExperience && hasNativeAudio && <div className="profile-volume-control" role="group" aria-label="Music volume control">
      <button type="button" className="profile-volume-mute" aria-label={musicMuted ? "Unmute music" : "Mute music"}
        onClick={() => setMusicMuted((value) => !value)}>
        {musicMuted || musicVolume === 0
          ? <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6M21 9l-5 6" /></svg>
          : <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>}
      </button>
      <input type="range" min="0" max="1" step="0.01" value={musicMuted ? 0 : musicVolume}
        aria-label="Profile music volume"
        onChange={(event) => { setMusicVolume(Number(event.currentTarget.value)); setMusicMuted(false); }} />
    </div>}
  </>;
}
