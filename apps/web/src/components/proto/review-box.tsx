"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/proto/icon";

// Shared confirm-screen parts: a stepper, a review list of what is about to happen, and an "Important" box for the
// consequences. Used by donate, request stage, approve and object, and the new program form.

export function Stepper({ steps, at }: { steps: string[]; at: number }) {
  return (
    <ol className="flowstep" aria-label={steps[at]}>
      {steps.map((s, i) => (
        <li key={s} className={i < at ? "is-done" : i === at ? "is-on" : ""} aria-current={i === at ? "step" : undefined}>
          <span className="flowstep-dot">{i < at ? <Icon name="check" /> : i + 1}</span>
          <span className="flowstep-label">{s}</span>
        </li>
      ))}
    </ol>
  );
}

export function ReviewBox({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <div className="review-box">
      <p className="flex items-center gap-2 font-medium">
        <Icon name="approvals" className="size-4" />
        {title}
      </p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ImportantBox({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <div className="important-box" role="note">
      <p className="flex items-center gap-2 font-medium">
        <Icon name="info" className="size-4" />
        {title}
      </p>
      <ul>
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
