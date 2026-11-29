"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions";

const ACCOUNTS = [
  { user: "dr.arjun", label: "Doctor" },
  { user: "phc1042", label: "PHC admin" },
  { user: "admin", label: "Platform" },
];

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <form action={action} className="stack">
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" type="text" autoComplete="username" defaultValue="dr.arjun" />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" defaultValue="swasth123" />
      </div>

      {state.error ? (
        <div className="banner banner-red small">{state.error}</div>
      ) : null}

      <button className="btn btn-primary btn-block" disabled={pending}>
        {pending ? "Signing in" : "Sign in"}
      </button>

      <div className="row small muted" style={{ justifyContent: "space-between", marginTop: 2 }}>
        <span>Prefilled with dr.arjun / swasth123; other accounts below are non-interactive reference chips.</span>
      </div>
      <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
        {ACCOUNTS.map((a) => (
          <span key={a.user} className="chip">
            <span className="mono">{a.user}</span>
            <span className="muted">{a.label}</span>
          </span>
        ))}
      </div>
    </form>
  );
}
