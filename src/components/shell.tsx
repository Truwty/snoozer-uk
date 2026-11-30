import Link from "next/link";
import type { ReactNode } from "react";

export function Brand() {
  return <Link className="brand" href="/" aria-label="snoozer.uk home"><svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect width="64" height="64" rx="17" fill="var(--accent)"/><path d="M19 21C10 26 9 37 12 45c3 8 11 12 20 10 7-2 12-7 14-14-5 4-13 4-19 0s-9-12-8-20Z" fill="var(--accent-ink)"/><circle cx="43" cy="22" r="4" fill="var(--accent-ink)"/></svg><span>snoozer<span className="brand-domain">.uk</span></span></Link>;
}

export function AuthShell({ title, description, children, brandInside = false }: { title: string; description: string; children: ReactNode; brandInside?: boolean }) {
  return <main className={"shell auth-layout" + (brandInside ? " auth-layout-login" : "")}>
    <aside className="auth-aside" aria-label="About Snoozer">
      <div className="auth-aside-brand"><Brand /></div>
      <div className="auth-aside-copy">
        <p className="eyebrow">YOUR SPACE, ALL IN ONE PLACE</p>
        <h2>Make your corner of the internet yours.</h2>
        <p>Bring your profile, links, projects and community together in one place that feels like you.</p>
      </div>
      <div className="auth-aside-points">
        <div><span aria-hidden="true">01</span><div><strong>Your page, your style</strong><p>Build a profile that feels like yours.</p></div></div>
        <div><span aria-hidden="true">02</span><div><strong>Everything connected</strong><p>Keep your links and content together.</p></div></div>
        <div><span aria-hidden="true">03</span><div><strong>Your account, protected</strong><p>Manage sign-in methods and security.</p></div></div>
      </div>
      <p className="auth-aside-caption">A place to be yourself.</p>
    </aside>
    <section className={"panel auth-panel" + (brandInside ? " auth-panel-login" : "")}>
      <div className="auth-panel-heading">
        <p className="eyebrow">SNOOZER ACCOUNT</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {children}
    </section>
  </main>;
}
