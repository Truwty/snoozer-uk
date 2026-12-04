"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { ProfileContent } from "@/lib/profile";
import { exportAppearance, importAppearance } from "@/lib/appearance-transfer";
import { defaultEffects, effectPresets, effectPresetsMap, effectsAllowed, type EffectTier, type ProfileEffects } from "@/lib/profile-effects";
import { canonicalProfileLinkDesignKey, profileDesignerFeaturesAllowed, resetLockedProfileDesignerOptions } from "@/lib/profile-designer";
import {
  deleteMyProfileTheme, getMyProfileThemeLimit, listMyProfileThemes, saveMyProfileTheme,
  type SavedProfileTheme,
} from "@/app/studio/profile-theme-actions";

type Appearance = ProfileContent["appearance"];
type LinkItem = ProfileContent["links"][number];
type DesignerPanel = "avatar" | "background" | "links" | "motion" | "library" | "themes";

const designerPanels: { id: DesignerPanel; label: string; description: string }[] = [
  { id: "avatar", label: "Avatar frame", description: "Frame style, colour, glow and motion." },
  { id: "background", label: "Background", description: "Adjust the existing image or video background." },
  { id: "links", label: "Link styling", description: "Style each destination without changing its URL." },
  { id: "motion", label: "Entrance motion", description: "Choose how profile elements arrive." },
  { id: "library", label: "Design library", description: "Explore frames, motion and complete visual presets." },
  { id: "themes", label: "Saved themes", description: "Save, reuse and transfer portable appearance settings." },
];

const rank: Record<EffectTier, number> = { free: 0, plus: 1, pro: 2, studio: 3 };
const frameTier: Record<string, EffectTier> = {
  none: "free", minimal: "free", double: "plus", glass: "plus",
  neon: "pro", gradient: "pro", pulse: "pro",
  orbit: "studio", chrome: "studio", holographic: "studio", royal: "studio", cyber: "studio", eclipse: "studio",
  laurel: "plus", "prism-ring": "plus", signal: "pro", starlight: "pro", shard: "studio", halo: "studio",
};
const linkTier: Record<string, EffectTier> = {
  solid: "free", outline: "plus", minimal: "plus", glass: "pro", gradient: "pro", neon: "studio",
};
const animationTier: Record<string, EffectTier> = {
  none: "free", fade: "free", rise: "plus", "slide-left": "plus", "slide-right": "plus", zoom: "plus",
  blur: "pro", flip: "pro", bounce: "pro", glitch: "studio",
  float: "plus", wipe: "plus", pop: "pro", unfold: "pro", snap: "studio",
};
const animationNames = ["none","fade","rise","slide-left","slide-right","zoom","blur","flip","bounce","glitch","float","wipe","pop","unfold","snap"] as const;
type LibraryPreset = Exclude<ProfileEffects["preset"], "none">;
const elementNames = ["avatar","username","bio","socials","links","sections","blocks","widgets"] as const;
const labels: Record<(typeof elementNames)[number], string> = {
  avatar: "Avatar", username: "Username", bio: "Profile intro", socials: "Social icons",
  links: "Text links", sections: "Sections", blocks: "Custom blocks", widgets: "Widgets",
};

function allows(required: EffectTier, tier: EffectTier) {
  return rank[required] <= rank[tier];
}

export function AdvancedProfileDesigner({
  appearance, links, theme, tier, onChange, onApplyTheme,
}: {
  appearance: Appearance;
  links: LinkItem[];
  theme: ProfileContent["theme"];
  tier: EffectTier;
  onChange: (appearance: Appearance) => void;
  onApplyTheme: (theme: ProfileContent["theme"], appearance: Appearance) => void;
}) {
  const [selectedUrl, setSelectedUrl] = useState(links[0]?.url ?? "");
  const [activePanel, setActivePanel] = useState<DesignerPanel>("avatar");
  const [themesLoading, setThemesLoading] = useState(true);
  const [themeName, setThemeName] = useState("");
  const [savedThemes, setSavedThemes] = useState<SavedProfileTheme[]>([]);
  const [themeLimit, setThemeLimit] = useState(1);
  const [notice, setNotice] = useState("");
  const [appearanceCode, setAppearanceCode] = useState("");
  const [editingThemeId, setEditingThemeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [libraryFrame, setLibraryFrame] = useState<NonNullable<Appearance["avatarFrame"]>["style"]>("laurel");
  const [libraryAnimation, setLibraryAnimation] = useState<(typeof animationNames)[number]>("float");
  const [libraryPreset, setLibraryPreset] = useState<LibraryPreset>("field-notes");

  useEffect(() => {
    let active = true;
    void Promise.all([listMyProfileThemes(), getMyProfileThemeLimit()]).then(([items, limit]) => {
      if (!active) return;
      setSavedThemes(items);
      setThemeLimit(limit);
      setThemesLoading(false);
    }).catch(() => {
      if (!active) return;
      setThemesLoading(false);
      setNotice("Saved themes are unavailable right now. Your current appearance remains unchanged.");
    });
    return () => { active = false; };
  }, []);

  const activeSelectedUrl = selectedUrl && links.some((link) => link.url === selectedUrl)
    ? selectedUrl : links[0]?.url ?? "";

  const frame: NonNullable<Appearance["avatarFrame"]> = appearance.avatarFrame ?? { style: "none" };
  const background: NonNullable<Appearance["backgroundAdjustments"]> = appearance.backgroundAdjustments ?? {};
  const entrance: NonNullable<Appearance["entranceAnimations"]> = appearance.entranceAnimations ?? { enabled: false };
  const elements = entrance.elements ?? {};
  const linkDesigns = appearance.linkDesign ?? [];
  const selectedLink = links.find((link) => link.url === activeSelectedUrl);
  const selectedDesign = linkDesigns.find((design) =>
    canonicalProfileLinkDesignKey(design.url) === canonicalProfileLinkDesignKey(activeSelectedUrl));
  const styleValue = selectedDesign?.style ?? "solid";

  function setFrame(patch: Partial<NonNullable<Appearance["avatarFrame"]>>) {
    onChange({ ...appearance, avatarFrame: { ...frame, ...patch } });
  }
  function setBackground(patch: Partial<NonNullable<Appearance["backgroundAdjustments"]>>) {
    onChange({ ...appearance, backgroundAdjustments: { ...background, ...patch } });
  }
  function setEntrance(patch: Partial<NonNullable<Appearance["entranceAnimations"]>>) {
    onChange({ ...appearance, entranceAnimations: { ...entrance, ...patch } });
  }
  function setElement(name: (typeof elementNames)[number], value: (typeof animationNames)[number]) {
    setEntrance({ enabled: true, elements: { ...elements, [name]: value } });
  }
  function applyLibraryAnimation() {
    if (!allows(animationTier[libraryAnimation] ?? "studio", tier)) {
      setNotice("That animation requires a higher Snoozer plan.");
      return;
    }
    setEntrance({ enabled: true, elements: {
      avatar: libraryAnimation, username: libraryAnimation, bio: libraryAnimation, socials: libraryAnimation,
      links: libraryAnimation, sections: libraryAnimation, blocks: libraryAnimation, widgets: libraryAnimation,
    } });
    setNotice("The selected animation was applied to all eight profile element groups. Save or publish your draft to keep it.");
  }
  function applyLibraryPreset() {
    const current = appearance.effects ?? defaultEffects;
    const next: ProfileEffects = { ...current, ...effectPresetsMap[libraryPreset], preset: libraryPreset, enabled: true };
    if (!effectsAllowed(next, tier)) {
      setNotice("This visual preset exceeds the effects available on your current plan.");
      return;
    }
    onChange({ ...appearance, effects: next });
    setNotice("Visual preset applied. You can refine its individual effects in the existing Effects editor.");
  }
  function setSelectedLink(patch: Partial<NonNullable<Appearance["linkDesign"]>[number]>) {
    if (!activeSelectedUrl) return;
    const key = canonicalProfileLinkDesignKey(activeSelectedUrl);
    const current = selectedDesign ?? { url: key, style: "solid" as const, shape: "soft" as const };
    const next = { ...current, ...patch, url: key };
    onChange({
      ...appearance,
      linkDesign: [...linkDesigns.filter((item) => canonicalProfileLinkDesignKey(item.url) !== key), next],
    });
  }
  function clearSelectedLink() {
    onChange({ ...appearance, linkDesign: linkDesigns.filter((item) => canonicalProfileLinkDesignKey(item.url) !== canonicalProfileLinkDesignKey(activeSelectedUrl)) });
  }
  function saveAllLinks() {
    const style = selectedDesign ?? { url: canonicalProfileLinkDesignKey(activeSelectedUrl), style: "solid" as const, shape: "soft" as const };
    onChange({
      ...appearance,
      linkDesign: links.map((link) => ({ ...style, url: canonicalProfileLinkDesignKey(link.url) })),
    });
    setNotice("The selected link design was applied to every profile link.");
  }

  async function saveTheme(id?: string) {
    setBusy(true);
    setNotice("");
    const result = await saveMyProfileTheme({ id, name: themeName, theme, appearance });
    setBusy(false);
    if (!result.success) {
      setNotice(result.message);
      return;
    }
    const items = await listMyProfileThemes();
    setSavedThemes(items);
    setThemeName("");
    setEditingThemeId(null);
    setNotice(id ? "Saved theme updated." : "Theme saved to your account.");
  }

  async function duplicateTheme(item: SavedProfileTheme) {
    setBusy(true);
    setNotice("");
    const result = await saveMyProfileTheme({
      name: (item.name + " Copy").slice(0,32), theme: item.theme, appearance: item.appearance,
    });
    setBusy(false);
    if (!result.success) { setNotice(result.message); return; }
    setSavedThemes(await listMyProfileThemes());
    setNotice("Theme duplicated.");
  }

  async function exportTheme(item: SavedProfileTheme) {
    const code = exportAppearance({ theme: item.theme, appearance: item.appearance });
    setAppearanceCode(code);
    try {
      await navigator.clipboard.writeText(code);
      setNotice("Appearance code copied. It excludes uploaded image and cursor assets.");
    } catch {
      setNotice("Appearance code is ready below. Select and copy it manually.");
    }
  }

  function importTheme() {
    const imported = importAppearance(appearanceCode);
    if (!imported) { setNotice("That appearance code is invalid or unsupported."); return; }
    onApplyTheme(imported.theme, imported.appearance);
    setNotice("Appearance code applied to the current draft. Save or publish it when ready.");
  }

  async function deleteTheme(id: string) {
    setBusy(true);
    setNotice("");
    const result = await deleteMyProfileTheme(id);
    setBusy(false);
    if (!result.success) {
      setNotice(result.message);
      return;
    }
    setSavedThemes((items) => items.filter((item) => item.id !== id));
    setNotice("Saved theme deleted.");
  }

  const previewStyle = useMemo(() => ({
    "--avatar-frame-color": frame.color ?? "#9b8cff",
    "--avatar-frame-secondary": frame.secondaryColor ?? "#48d8c8",
  } as CSSProperties), [frame.color, frame.secondaryColor]);

  return <section className="profile-designer stack" aria-labelledby="profile-designer-title">
    <header className="profile-designer-heading">
      <div><p className="eyebrow">STUDIO / ADVANCED DESIGNER</p><h2 id="profile-designer-title">Advanced Profile Designer</h2>
        <p className="muted">Fine-tune your avatar, background, links and entrance motion. Every change updates the live Studio preview.</p></div>
      <span className="profile-designer-plan">{tier.toUpperCase()} PLAN</span>
    </header>
    {!profileDesignerFeaturesAllowed(appearance, tier) && <div className="profile-designer-plan-reset" role="group" aria-label="Reset locked customisation options">
      <p className="muted">Some saved settings are not available on your current plan. Reset only the locked options to keep using the rest of your design.</p>
      <button type="button" className="button small" onClick={() => {
        onChange(resetLockedProfileDesignerOptions(appearance, tier));
        setNotice("Locked options were reset for your current plan. Save or publish your draft to apply the changes.");
      }}>Reset locked options</button>
    </div>}

    <nav className="profile-designer-nav" role="tablist" aria-label="Advanced appearance settings">
      {designerPanels.map((panel, index) => <button key={panel.id} type="button" role="tab"
        id={"profile-designer-tab-" + panel.id}
        aria-selected={activePanel === panel.id}
        aria-controls={"profile-designer-panel-" + panel.id}
        tabIndex={activePanel === panel.id ? 0 : -1}
        onClick={() => setActivePanel(panel.id)}
        onKeyDown={(event) => {
          const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          const next = event.key === "Home" ? 0 : event.key === "End" ? designerPanels.length - 1
            : direction ? (index + direction + designerPanels.length) % designerPanels.length : null;
          if (next !== null) {
            event.preventDefault();
            const panelId = designerPanels[next].id;
            setActivePanel(panelId);
            document.getElementById("profile-designer-tab-" + panelId)?.focus();
          }
        }}>
        <strong>{panel.label}</strong><small>{panel.description}</small>
      </button>)}
    </nav>

    <section id="profile-designer-panel-avatar" role="tabpanel" aria-labelledby="profile-designer-tab-avatar"
      hidden={activePanel !== "avatar"} className="profile-designer-tab-panel">
    <fieldset className="profile-designer-panel stack">
      <legend>Avatar frame</legend>
      <div className="profile-designer-avatar-demo" style={previewStyle} data-frame={frame.style} data-motion={frame.motion ?? "none"}>
        <span>{links[0]?.label?.slice(0,1)?.toUpperCase() || "S"}</span>
      </div>
      <div className="profile-designer-grid">
        <label>Frame style
          <select value={frame.style} onChange={(event) => setFrame({ style: event.target.value as NonNullable<Appearance["avatarFrame"]>["style"] })}>
            {(["none","minimal","double","glass","neon","gradient","pulse","orbit","chrome","holographic","royal","cyber","eclipse","laurel","prism-ring","signal","starlight","shard","halo"] as const).map((value) => {
              const required = frameTier[value];
              return <option key={value} value={value} disabled={!allows(required, tier)}>{value.replaceAll("-"," ").replace(/^./, (letter) => letter.toUpperCase())}{required === "free" ? "" : " · " + required.toUpperCase()}</option>;
            })}
          </select>
        </label>
        <label>Frame thickness: {frame.width ?? 3}px
          <input type="range" min="1" max="16" value={frame.width ?? 3} onChange={(event) => setFrame({ width: Number(event.target.value) })}/>
        </label>
        <label>Frame colour
          <input type="color" value={frame.color ?? "#9b8cff"} onChange={(event) => setFrame({ color: event.target.value })}/>
        </label>
        <label>Second colour
          <input type="color" value={frame.secondaryColor ?? "#48d8c8"} onChange={(event) => setFrame({ secondaryColor: event.target.value })}/>
        </label>
        <label>Glow intensity: {frame.glow ?? 35}%
          <input type="range" min="0" max={allows("pro", tier) ? 100 : 35} step="1" value={Math.min(frame.glow ?? 35, allows("pro", tier) ? 100 : 35)} onChange={(event) => setFrame({ glow: Number(event.target.value) })}/>
        </label>
        <label>Frame motion
          <select value={frame.motion ?? "none"} onChange={(event) => setFrame({ motion: event.target.value as NonNullable<Appearance["avatarFrame"]>["motion"] })}>
            <option value="none">Static</option><option value="pulse" disabled={!allows("plus", tier)}>Pulse · PLUS</option>
            <option value="rotate" disabled={!allows("pro", tier)}>Rotate · PRO</option>
            <option value="shimmer" disabled={!allows("studio", tier)}>Shimmer · STUDIO</option>
          </select>
        </label>
      </div>
      {!allows(frameTier[frame.style] ?? "studio", tier) && <p className="message error">This frame needs a higher plan. <Link href="/pricing">Compare plans</Link>.</p>}
    </fieldset>
    </section>

    <section id="profile-designer-panel-background" role="tabpanel" aria-labelledby="profile-designer-tab-background"
      hidden={activePanel !== "background"} className="profile-designer-tab-panel">
    <fieldset className="profile-designer-panel stack">
      <legend>Background adjustment</legend>
      <p className="muted">These controls affect the selected image or video background only. They do not blur your card, avatar or text.</p>
      <div className="profile-designer-grid">
        <label>Zoom: {background.zoom ?? 100}%
          <input type="range" min="100" max={tier === "studio" ? 220 : 160} step="1" value={background.zoom ?? 100} onChange={(event) => setBackground({ zoom: Number(event.target.value) })}/>
        </label>
        <label>Horizontal position: {background.positionX ?? 0}
          <input type="range" min="-100" max="100" step="1" value={background.positionX ?? 0} onChange={(event) => setBackground({ positionX: Number(event.target.value) })}/>
        </label>
        <label>Vertical position: {background.positionY ?? 0}
          <input type="range" min="-100" max="100" step="1" value={background.positionY ?? 0} onChange={(event) => setBackground({ positionY: Number(event.target.value) })}/>
        </label>
        <label>Brightness: {background.brightness ?? 100}%
          <input type="range" min="50" max="150" value={background.brightness ?? 100} disabled={!allows("plus", tier) && (background.brightness ?? 100) === 100} onChange={(event) => setBackground({ brightness: Number(event.target.value) })}/>
          <small>Plus and above</small>
        </label>
        <label>Contrast: {background.contrast ?? 100}%
          <input type="range" min="50" max="150" value={background.contrast ?? 100} disabled={!allows("plus", tier) && (background.contrast ?? 100) === 100} onChange={(event) => setBackground({ contrast: Number(event.target.value) })}/>
          <small>Plus and above</small>
        </label>
        <label>Saturation: {background.saturation ?? 100}%
          <input type="range" min="0" max="200" value={background.saturation ?? 100} disabled={!allows("plus", tier) && (background.saturation ?? 100) === 100} onChange={(event) => setBackground({ saturation: Number(event.target.value) })}/>
          <small>Plus and above</small>
        </label>
        <label>Background blur: {background.blur ?? 0}px
          <input type="range" min="0" max="20" value={background.blur ?? 0} disabled={!allows("pro", tier) && (background.blur ?? 0) === 0} onChange={(event) => setBackground({ blur: Number(event.target.value) })}/>
          <small>Pro and above</small>
        </label>
        <label>Overlay colour
          <input type="color" value={background.overlayColor ?? "#000000"} disabled={!allows("pro", tier) && !background.overlayColor} onChange={(event) => setBackground({ overlayColor: event.target.value })}/>
          <small>Pro and above</small>
        </label>
        <label>Overlay opacity: {background.overlayOpacity ?? 0}%
          <input type="range" min="0" max="80" value={background.overlayOpacity ?? 0} disabled={!allows("pro", tier) && (background.overlayOpacity ?? 0) === 0} onChange={(event) => setBackground({ overlayOpacity: Number(event.target.value) })}/>
          <small>Pro and above</small>
        </label>
        <label>Image fit
          <select value={background.fit ?? "cover"} onChange={(event) => setBackground({ fit: event.target.value as "cover" | "contain" | "fill" })}>
            <option value="cover">Cover</option><option value="contain">Contain</option><option value="fill">Fill</option>
          </select>
        </label>
      </div>
      {!allows("plus", tier) && <p className="muted">Colour tuning is locked to Plus and above. Overlay and blur controls require Pro.</p>}
      {!allows("pro", tier) && <p className="muted">Advanced overlays and background blur are locked to Pro and Studio.</p>}
      {(background.overlayColor || (background.blur ?? 0) > 0 || (background.overlayOpacity ?? 0) > 0) && !allows("pro", tier) &&
        <button type="button" className="button small" onClick={() => setBackground({ overlayColor: undefined, overlayOpacity: 0, blur: 0 })}>
          Reset premium overlay settings
        </button>}
    </fieldset>
    </section>

    <section id="profile-designer-panel-links" role="tabpanel" aria-labelledby="profile-designer-tab-links"
      hidden={activePanel !== "links"} className="profile-designer-tab-panel">
    <fieldset className="profile-designer-panel stack">
      <legend>Custom link designer</legend>
      {!links.length ? <p className="muted">Add a profile link first, then return here to style it.</p> : <>
        <label>Choose a link
          <select value={activeSelectedUrl} onChange={(event) => setSelectedUrl(event.target.value)}>
            {links.map((link, index) => <option key={link.url + index} value={link.url}>{link.label}</option>)}
          </select>
        </label>
        <div className="profile-designer-grid">
          <label>Button style
            <select value={styleValue} onChange={(event) => setSelectedLink({ style: event.target.value as NonNullable<Appearance["linkDesign"]>[number]["style"] })}>
              {(["solid","outline","minimal","glass","gradient","neon"] as const).map((value) =>
                <option key={value} value={value} disabled={!allows(linkTier[value], tier)}>{value[0].toUpperCase()+value.slice(1)}{linkTier[value] === "free" ? "" : " · "+linkTier[value].toUpperCase()}</option>)}
            </select>
          </label>
          <label>Button shape
            <select value={selectedDesign?.shape ?? "soft"} onChange={(event) => setSelectedLink({ shape: event.target.value as "square" | "soft" | "pill" })}>
              <option value="square">Square</option><option value="soft">Soft</option><option value="pill">Pill</option>
            </select>
          </label>
          <label>Button background
            <input type="color" value={selectedDesign?.background ?? "#222630"} onChange={(event) => setSelectedLink({ background: event.target.value })}/>
          </label>
          <label>Text colour
            <input type="color" value={selectedDesign?.foreground ?? "#f5f6fa"} onChange={(event) => setSelectedLink({ foreground: event.target.value })}/>
          </label>
          <label>Border colour
            <input type="color" value={selectedDesign?.borderColor ?? "#737b91"} onChange={(event) => setSelectedLink({ borderColor: event.target.value })}/>
          </label>
          <label>Border thickness: {selectedDesign?.borderWidth ?? 1}px
            <input type="range" min="0" max="5" value={selectedDesign?.borderWidth ?? 1} onChange={(event) => setSelectedLink({ borderWidth: Number(event.target.value) })}/>
          </label>
          <label>Hover effect
            <select value={selectedDesign?.hover ?? "none"} onChange={(event) => setSelectedLink({ hover: event.target.value as "none" | "lift" | "glow" | "scale" | "shine" })}>
              <option value="none">None</option><option value="lift">Lift · PLUS</option>
              <option value="shine">Shine · PLUS</option><option value="scale">Scale · PLUS</option>
              <option value="glow" disabled={!allows("pro", tier)}>Glow · PRO</option>
            </select>
          </label>
        </div>
        <div className="actions">
          <button type="button" className="button small" onClick={saveAllLinks}>Apply to all links</button>
          <button type="button" className="button small" onClick={clearSelectedLink}>Reset selected link</button>
        </div>
        <p className="muted">Each style is attached to its destination URL, so changing the order of your links does not change their design.</p>
        {selectedLink && <p className="sr-only" aria-live="polite">Editing {selectedLink.label}.</p>}
      </>}
    </fieldset>
    </section>

    <section id="profile-designer-panel-motion" role="tabpanel" aria-labelledby="profile-designer-tab-motion"
      hidden={activePanel !== "motion"} className="profile-designer-tab-panel">
    <fieldset className="profile-designer-panel stack">
      <legend>Entrance animation builder</legend>
      <label className="check"><input type="checkbox" checked={entrance.enabled} onChange={(event) => setEntrance({ enabled: event.target.checked })}/> Enable entrance animations</label>
      <p className="muted">Choose a separate arrival for each part of your profile. Animations play once when the page loads.</p>
      <div className="profile-designer-grid">
        {elementNames.map((name) => <label key={name}>{labels[name]}
          <select value={elements[name] ?? "none"} onChange={(event) => setElement(name, event.target.value as (typeof animationNames)[number])}>
            {animationNames.map((animation) => <option key={animation} value={animation} disabled={!allows(animationTier[animation], tier)}>
              {animation.replaceAll("-"," ").replace(/^./,(letter)=>letter.toUpperCase())}{animationTier[animation] === "free" ? "" : " · "+animationTier[animation].toUpperCase()}
            </option>)}
          </select>
        </label>)}
        <label>Duration: {entrance.duration ?? 700}ms
          <input type="range" min="150" max="2400" step="50" value={entrance.duration ?? 700} disabled={!allows("plus", tier) && (entrance.duration ?? 700) === 700} onChange={(event) => setEntrance({ enabled: true, duration: Number(event.target.value) })}/>
        </label>
        <label>Initial delay: {entrance.delay ?? 0}ms
          <input type="range" min="0" max="2000" step="50" value={entrance.delay ?? 0} disabled={!allows("plus", tier) && (entrance.delay ?? 0) === 0} onChange={(event) => setEntrance({ enabled: true, delay: Number(event.target.value) })}/>
        </label>
        <label>Stagger: {entrance.stagger ?? 0}ms
          <input type="range" min="0" max="1000" step="25" value={entrance.stagger ?? 0} disabled={!allows("pro", tier) && (entrance.stagger ?? 0) === 0} onChange={(event) => setEntrance({ enabled: true, stagger: Number(event.target.value) })}/>
        </label>
        <label>Easing
          <select value={entrance.easing ?? "ease-out"} onChange={(event) => setEntrance({ enabled: true, easing: event.target.value as "ease" | "ease-in" | "ease-out" | "ease-in-out" | "spring" })}>
            <option value="ease-out">Smooth</option><option value="ease" disabled={!allows("plus", tier)}>Ease</option><option value="ease-in" disabled={!allows("plus", tier)}>Ease in</option>
            <option value="ease-in-out" disabled={!allows("plus", tier)}>Ease in/out</option><option value="spring" disabled={!allows("pro", tier)}>Spring · PRO</option>
          </select>
        </label>
      </div>
      <p className="muted">Snoozer disables decorative motion for visitors who request reduced motion. Profile content remains visible.</p>
    </fieldset>
    </section>

    <section id="profile-designer-panel-library" role="tabpanel" aria-labelledby="profile-designer-tab-library"
      hidden={activePanel !== "library"} className="profile-designer-tab-panel">
      <fieldset className="profile-designer-panel stack">
        <legend>Expanded avatar frame collection</legend>
        <p className="muted">Choose a frame to preview it on your Studio canvas. The frame changes the avatar treatment only; it never changes your uploaded image.</p>
        <div className="profile-designer-library-frame-grid">
          {(["laurel","prism-ring","signal","starlight","shard","halo"] as const).map((value) => (
            <button key={value} type="button" className="profile-designer-library-frame"
              aria-pressed={frame.style === value} disabled={!allows(frameTier[value], tier)}
              onClick={() => { setLibraryFrame(value); setFrame({ style: value }); }}>
              <span className="profile-designer-library-frame-preview" data-frame={value} aria-hidden="true"><span/></span>
              <strong>{value.replaceAll("-"," ").replace(/^./,(letter)=>letter.toUpperCase())}</strong>
              <small>{frameTier[value].toUpperCase()}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="profile-designer-panel stack">
        <legend>New entrance animations</legend>
        <p className="muted">Apply one of the new arrivals to all eight profile element groups, then fine-tune individual elements in the Motion tab.</p>
        <div className="profile-designer-grid">
          <label>Animation
            <select value={libraryAnimation} onChange={(event) => setLibraryAnimation(event.target.value as (typeof animationNames)[number])}>
              {(["float","wipe","pop","unfold","snap"] as const).map((value) => (
                <option key={value} value={value} disabled={!allows(animationTier[value], tier)}>
                  {value[0].toUpperCase()+value.slice(1)} · {animationTier[value].toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <div className="profile-designer-library-action">
            <button type="button" className="button primary" disabled={!allows(animationTier[libraryAnimation], tier)} onClick={applyLibraryAnimation}>Apply to all profile elements</button>
          </div>
        </div>
      </fieldset>
      <fieldset className="profile-designer-panel stack">
        <legend>Complete visual presets</legend>
        <p className="muted">Presets combine approved background, border, particle, link and text effects. They remain editable after application.</p>
        <div className="profile-designer-grid">
          <label>Visual preset
            <select value={libraryPreset} onChange={(event) => setLibraryPreset(event.target.value as LibraryPreset)}>
              {effectPresets.filter((value): value is LibraryPreset => value !== "none").map((value) => (
                <option key={value} value={value} disabled={!allows(effectTierForOption("preset", value), tier)}>
                  {value.replaceAll("-"," ").replace(/^./,(letter)=>letter.toUpperCase())} · {effectTierForOption("preset", value).toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <div className="profile-designer-library-action">
            <button type="button" className="button primary" disabled={!allows(effectTierForOption("preset", libraryPreset), tier)} onClick={applyLibraryPreset}>Apply visual preset</button>
          </div>
        </div>
        <p className="muted">Free profiles keep their existing free gradient options. Plus, Pro and Studio presets respect the same server-side effect limits as the Effects editor.</p>
      </fieldset>
      <fieldset className="profile-designer-panel stack">
        <legend>More ready-made profile designs</legend>
        <p className="muted">The first-party design gallery now includes six additional compositions across the four existing colour palettes.</p>
        <p><strong>144 designs · 36 compositions · 4 palettes</strong></p>
        <Link className="button small" href="/templates">Browse the full template gallery</Link>
      </fieldset>
    </section>

    <section id="profile-designer-panel-themes" role="tabpanel" aria-labelledby="profile-designer-tab-themes"
      hidden={activePanel !== "themes"} className="profile-designer-tab-panel">
    <fieldset className="profile-designer-panel stack">
      <legend>My saved themes</legend>
      <p className="muted">Save your current visual setup to reuse it across your profiles. Uploaded backgrounds, videos and private cursor assets are not copied into a theme.</p>
      <div className="profile-designer-grid">
        <label>Preset name
          <input maxLength={32} value={themeName} placeholder="e.g. Nocturne" onChange={(event) => setThemeName(event.target.value)}/>
        </label>
        <div className="profile-designer-theme-save">
          <button type="button" className="button primary" disabled={busy || !themeName.trim() || (!editingThemeId && savedThemes.length >= themeLimit)}
            onClick={() => void saveTheme(editingThemeId ?? undefined)}>{busy ? "Saving…" : editingThemeId ? "Update saved theme" : "Save current theme"}</button>
          {editingThemeId && <button type="button" className="button small" disabled={busy} onClick={() => {setEditingThemeId(null);setThemeName("");}}>Cancel edit</button>}
          <small>{savedThemes.length} / {themeLimit} theme slots used</small>
        </div>
      </div>
      {themesLoading ? <p className="muted" role="status">Loading saved themes…</p>
        : savedThemes.length > 0 ? <div className="profile-designer-theme-list">
        {savedThemes.map((item) => <article key={item.id} className="profile-designer-theme-item">
          <div><strong>{item.name}</strong><small>{item.theme} · saved theme</small></div>
          <div className="actions">
            <button type="button" className="button small" disabled={busy} onClick={() => onApplyTheme(item.theme, item.appearance)}>Apply</button>
            <button type="button" className="button small" disabled={busy} onClick={() => { setEditingThemeId(item.id); setThemeName(item.name); onApplyTheme(item.theme, item.appearance); setNotice("Change the appearance above, then choose Update saved theme."); }}>Edit</button>
            <button type="button" className="button small" disabled={busy || savedThemes.length >= themeLimit} onClick={() => void duplicateTheme(item)}>Duplicate</button>
            <button type="button" className="button small" disabled={busy} onClick={() => void exportTheme(item)}>Export</button>
            <button type="button" className="button small danger" disabled={busy} onClick={() => void deleteTheme(item.id)}>Delete</button>
          </div>
        </article>)}
      </div> : <p className="muted">No saved themes yet.</p>}
      <label>Appearance code
        <textarea rows={3} maxLength={2048} value={appearanceCode} spellCheck={false}
          onChange={(event) => setAppearanceCode(event.target.value)} placeholder="Paste a Snoozer appearance code to import it." />
      </label>
      <div className="actions">
        <button type="button" className="button small" disabled={!appearanceCode.trim()} onClick={importTheme}>Import appearance code</button>
      </div>
      <p className="muted">Saved theme limits are determined by your current verified plan: Free 1 · Plus 5 · Pro 20 · Studio 50.</p>
    </fieldset>
    </section>
    {notice && <p role="status" aria-live="polite" className="message profile-designer-notice">{notice}</p>}
  </section>;
}
