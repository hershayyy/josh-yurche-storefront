"use client";

import { useActionState, useState, type ReactNode } from "react";
import { submitCommissionRequest } from "@/app/commissions/actions";

const controlClass =
  "w-full border border-line bg-transparent px-3 py-3 text-base leading-6 text-foreground";

const emptyDetails = {
  name: "",
  email: "",
  description: "",
  size: "",
  budget: "",
  deadline: "",
  reference: "",
};

export function CommissionForm() {
  const [state, action, pending] = useActionState(submitCommissionRequest, null);
  const [details, setDetails] = useState(emptyDetails);

  if (state?.ok) {
    return (
      <p className="mt-8 border border-line bg-mat px-4 py-3 text-sm leading-6" role="status">
        Your request was sent.
      </p>
    );
  }

  function update(name: keyof typeof emptyDetails, value: string) {
    setDetails((current) => ({ ...current, [name]: value }));
  }

  return (
    <form action={action} className="mt-8 flex flex-col gap-5">
      {state?.error ? (
        <p
          id="commission-error"
          role="alert"
          className="border border-line bg-mat px-4 py-3 text-sm leading-6"
        >
          {state.error}
        </p>
      ) : null}

      <Field id="commission-name" label="Name">
        <input
          id="commission-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          maxLength={80}
          value={details.name}
          onChange={(event) => update("name", event.target.value)}
          className={controlClass}
        />
      </Field>

      <Field id="commission-email" label="Email">
        <input
          id="commission-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={254}
          value={details.email}
          onChange={(event) => update("email", event.target.value)}
          className={controlClass}
        />
      </Field>

      <Field id="commission-description" label="Project description">
        <textarea
          id="commission-description"
          name="description"
          rows={6}
          required
          maxLength={4000}
          value={details.description}
          onChange={(event) => update("description", event.target.value)}
          className={controlClass}
        />
      </Field>

      <h2 className="pt-3 text-xs uppercase tracking-[0.16em] text-muted">
        Optional details
      </h2>

      <Field id="commission-size" label="Size" optional>
        <input
          id="commission-size"
          name="size"
          type="text"
          maxLength={120}
          value={details.size}
          onChange={(event) => update("size", event.target.value)}
          className={controlClass}
        />
      </Field>

      <Field id="commission-budget" label="Budget" optional>
        <input
          id="commission-budget"
          name="budget"
          type="text"
          maxLength={120}
          value={details.budget}
          onChange={(event) => update("budget", event.target.value)}
          className={controlClass}
        />
      </Field>

      <Field id="commission-deadline" label="Deadline" optional>
        <input
          id="commission-deadline"
          name="deadline"
          type="text"
          maxLength={120}
          value={details.deadline}
          onChange={(event) => update("deadline", event.target.value)}
          className={controlClass}
        />
      </Field>

      <Field id="commission-reference" label="Reference link" optional>
        <input
          id="commission-reference"
          name="reference"
          type="url"
          inputMode="url"
          autoComplete="url"
          maxLength={500}
          value={details.reference}
          onChange={(event) => update("reference", event.target.value)}
          className={controlClass}
        />
      </Field>

      <button
        type="submit"
        disabled={pending}
        aria-describedby={state?.error ? "commission-error" : undefined}
        className="mt-2 inline-flex min-h-11 items-center justify-center bg-foreground px-5 text-sm text-background disabled:cursor-not-allowed disabled:opacity-40"
      >
        {pending ? "Sending…" : "Submit request"}
      </button>
    </form>
  );
}

function Field({
  id,
  label,
  optional = false,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm">
        {label}{" "}
        <span className="text-muted">{optional ? "(optional)" : "(required)"}</span>
      </label>
      {children}
    </div>
  );
}
