import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  const legacyVariant = variant === "secondary" ? "" : " " + variant;
  return (
    <button
      className={"button sz-button sz-button--" + variant + legacyVariant + (className ? " " + className : "")}
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field sz-field">{label}{children}</label>;
}

export function Select({
  label,
  children,
  className = "",
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <Field label={label}>
      <select className={"select sz-control" + (className ? " " + className : "")} {...props}>
        {children}
      </select>
    </Field>
  );
}

export function FileDrop({
  label,
  hint,
  hintId,
  ref,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint: string;
  hintId?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <label className="file-drop sz-field">
      {label}
      <input type="file" ref={ref} aria-label={label} className={"sz-control" + (className ? " " + className : "")} {...props} />
      <small id={hintId} className="sz-help">{hint}</small>
    </label>
  );
}

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="disclosure sz-card"><summary>{title}</summary><div className="stack sz-stack">{children}</div></details>;
}

export function StatCard({ label, value, description }: { label: string; value: ReactNode; description?: string }) {
  return <div className="stat-card sz-stat-card"><p className="muted">{label}</p><strong>{value}</strong>{description && <small>{description}</small>}</div>;
}

export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  return <div className="analytics-context-wrap sz-scroll-region" role="region" aria-label={label} tabIndex={0}>{children}</div>;
}

export function EmptyState({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="empty-state sz-empty-state sz-stack"><h2>{title}</h2><p className="muted">{description}</p><div>{children}</div></section>;
}

export function Card({ children }: { children: ReactNode }) {
  return <section className="panel stack sz-card">{children}</section>;
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="page-header stack sz-page-header"><h1>{title}</h1>{description && <p className="muted">{description}</p>}{children}</header>;
}

export function Toast({ message, kind }: { message: string; kind: string }) {
  return <p className={"message toast sz-badge " + (kind === "error" ? "sz-badge--danger" : "sz-badge--success")} role={kind === "error" ? "alert" : "status"}>{message}</p>;
}

export function ProgressBar({ label, value, max, description }: { label: string; value: number; max: number; description: string }) {
  const safeMax = Math.max(1, max);
  const safeValue = Math.min(Math.max(0, value), safeMax);
  return (
    <div className="usage-progress sz-progress">
      <progress aria-label={label} aria-valuetext={description} value={safeValue} max={safeMax} />
      <span>{description}</span>
    </div>
  );
}
