"use client";

import Link from "next/link";
import { useState } from "react";
import { updateMyProfileOnboardingProgress } from "@/app/studio/onboarding-actions";

type Progress = {
  current_step: number;
  completed: boolean;
  dismissed: boolean;
};

type Props = {
  profileId: string;
  progress: Progress;
};

const steps = [
  {
    title: "Choose a design",
    description: "Start with one of Snoozer’s profile designs. You can customise every supported detail afterwards.",
    action: "Browse themes",
    path: "/studio/templates",
  },
  {
    title: "Upload your avatar",
    description: "Add a profile picture so visitors can recognise your page. You can keep the current default instead.",
    action: "Open avatar and design settings",
    path: "/studio/customize",
  },
  {
    title: "Introduce yourself",
    description: "Set the display name and write a short biography. You can change both whenever you like.",
    action: "Edit profile details",
    path: "/studio/builder",
  },
  {
    title: "Add your socials",
    description: "Add the social and gaming links you want visitors to find. Hidden links stay out of the public profile.",
    action: "Manage social links",
    path: "/studio/links",
  },
  {
    title: "Preview and publish",
    description: "Check the desktop and mobile previews. Publishing is always your choice; Snoozer never publishes automatically.",
    action: "Open Page Builder",
    path: "/studio/builder",
  },
] as const;

export function StudioSetupAssistant({ profileId, progress }: Props) {
  const [currentStep, setCurrentStep] = useState(Math.max(0, Math.min(4, progress.current_step)));
  const [completed, setCompleted] = useState(progress.completed);
  const [dismissed, setDismissed] = useState(progress.dismissed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const step = steps[currentStep];
  const href = step.path + "?profile=" + encodeURIComponent(profileId);

  async function persist(next: {
    currentStep: number;
    completed: boolean;
    dismissed: boolean;
  }) {
    if (busy) return;
    setBusy(true);
    setError("");
    const result = await updateMyProfileOnboardingProgress({
      profileId,
      currentStep: next.currentStep,
      completed: next.completed,
      dismissed: next.dismissed,
    });
    setBusy(false);

    if (!result.success) {
      setError(result.message);
      return false;
    }

    setCurrentStep(next.currentStep);
    setCompleted(next.completed);
    setDismissed(next.dismissed);
    return true;
  }

  if (completed) {
    return (
      <section className="studio-setup-assistant is-complete" aria-labelledby="studio-setup-title">
        <div className="studio-setup-assistant-copy">
          <p className="eyebrow">GETTING STARTED</p>
          <h2 id="studio-setup-title">You’re ready to build</h2>
          <p>Your setup guide is complete. You can keep editing your profile whenever you like.</p>
        </div>
        <Link className="button small" href={"/studio/builder?profile=" + encodeURIComponent(profileId)}>
          Continue editing <span aria-hidden="true">↗</span>
        </Link>
      </section>
    );
  }

  if (dismissed) {
    return (
      <section className="studio-setup-assistant is-collapsed" aria-label="Profile setup assistant">
        <div>
          <p className="eyebrow">GETTING STARTED</p>
          <strong>Your setup is saved</strong>
          <p>Your place in the guide is remembered. Resume whenever you’re ready.</p>
        </div>
        <button type="button" className="button small primary" disabled={busy}
          onClick={() => void persist({ currentStep, completed: false, dismissed: false })}>
          Resume setup
        </button>
        {error && <p className="studio-setup-error" role="alert">{error}</p>}
      </section>
    );
  }

  return (
    <section className="studio-setup-assistant" aria-labelledby="studio-setup-title" aria-busy={busy}>
      <div className="studio-setup-heading">
        <div>
          <p className="eyebrow">YOUR FIRST PROFILE</p>
          <h2 id="studio-setup-title">Let’s get your page ready</h2>
          <p>Five small steps. Your work saves as a private draft while you build.</p>
        </div>
        <button type="button" className="studio-setup-pause" disabled={busy}
          onClick={() => void persist({ currentStep, completed: false, dismissed: true })}>
          Pause for now
        </button>
      </div>

      <div className="studio-setup-progress">
        <div className="studio-setup-progress-label">
          <span>Step {currentStep + 1} of {steps.length}</span>
          <strong>{Math.round((currentStep / steps.length) * 100)}% complete</strong>
        </div>
        <div className="studio-setup-progress-track" role="progressbar" aria-label="Profile setup progress"
          aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={currentStep}>
          <span style={{ width: ((currentStep / steps.length) * 100) + "%" }} />
        </div>
        <ol className="studio-setup-step-list">
          {steps.map((item, index) => (
            <li key={item.title} data-current={index === currentStep ? "true" : undefined}
              data-complete={index < currentStep ? "true" : undefined}>
              <span aria-hidden="true">{index < currentStep ? "✓" : index + 1}</span>
              <span>{item.title}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="studio-setup-current-step">
        <div>
          <p className="eyebrow">STEP {currentStep + 1}</p>
          <h3>{step.title}</h3>
          <p>{step.description}</p>
        </div>
        <Link className="button small" href={href}>
          {step.action} <span aria-hidden="true">↗</span>
        </Link>
      </div>

      {error && <p className="studio-setup-error" role="alert">{error}</p>}

      <div className="studio-setup-actions">
        <button type="button" className="button small" disabled={busy || currentStep === 0}
          onClick={() => void persist({ currentStep: currentStep - 1, completed: false, dismissed: false })}>
          Back
        </button>
        <button type="button" className="button small primary" disabled={busy}
          onClick={() => void persist({
            currentStep: Math.min(4, currentStep + 1),
            completed: currentStep === 4,
            dismissed: false,
          })}>
          {busy ? "Saving…" : currentStep === 4 ? "Finish setup" : "Mark complete & continue"}
        </button>
      </div>
    </section>
  );
}
