"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function AuthForm({ destination = "/", initialRegister = false }: { destination?: string; initialRegister?: boolean }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [visiblePassword, setVisiblePassword] = useState(false);
  const [registering, setRegistering] = useState(initialRegister);
  const [instructor, setInstructor] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    const payload = Object.fromEntries(data.entries());
    try {
      const response = await fetch(`/api/auth/${registering ? "register" : "login"}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setError(result.error?.message ?? result.error ?? "Could not sign in."); return; }
      router.replace(destination);
      router.refresh();
    } catch {
      setError("Could not reach CodeLens. Try again.");
    } finally { setBusy(false); }
  }

  return (
    <form method="post" action="/api/auth/login" onSubmit={submit} className="grid gap-4"><h2 className="desk-title">{registering ? "Create an account" : "Log in"}</h2>
      {registering && <fieldset className="account-type"><legend>I am a</legend><div>
        <label><input type="radio" name="accountType" value="student" checked={!instructor} onChange={() => setInstructor(false)} />Student</label>
        <label><input type="radio" name="accountType" value="instructor" checked={instructor} onChange={() => setInstructor(true)} />Instructor</label>
      </div></fieldset>}
      {registering && <label className="grid gap-1 text-sm font-medium">Full name<input required name="name" minLength={2} maxLength={100} autoComplete="name" className="rounded border border-neutral-300 px-3 py-2" /></label>}
      {registering && <label className="grid gap-1 text-sm font-medium">Email<input required name="email" type="email" autoComplete="email" className="rounded border border-neutral-300 px-3 py-2" /></label>}
      <label className="grid gap-1 text-sm font-medium">Username<input required name="username" autoCapitalize="none" spellCheck={false} minLength={3} maxLength={30} autoComplete="username" className="rounded border border-neutral-300 px-3 py-2" /></label>
      <div className="password-field"><label htmlFor="account-password">Password</label><div><input id="account-password" required name="password" type={visiblePassword ? "text" : "password"} minLength={registering ? 8 : 1} maxLength={128} autoComplete={registering ? "new-password" : "current-password"} className="rounded border border-neutral-300 px-3 py-2" /><button type="button" aria-pressed={visiblePassword} onClick={() => setVisiblePassword(!visiblePassword)}>{visiblePassword ? "Hide" : "Show"}</button></div></div>
      {registering && <p className="field-hint">Use at least 8 characters for your password.</p>}
      {registering && instructor && <label className="grid gap-1 text-sm font-medium">Instructor invite code<input required name="inviteCode" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={128} aria-describedby="invite-hint" className="rounded border border-neutral-300 px-3 py-2" /></label>}
      {registering && instructor && <p id="invite-hint" className="field-hint">Ask whoever runs your CodeLens site for this code.</p>}
      <button disabled={!ready || busy} className="rounded bg-indigo-700 px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Please wait…" : registering ? instructor ? "Create instructor account" : "Create student account" : "Log in"}</button>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="button" className="text-sm text-blue-800 underline" disabled={busy} onClick={() => { setVisiblePassword(false); setRegistering(!registering); setError(""); }}>
        {registering ? "Already have an account? Log in" : "New here? Create an account"}
      </button>
    </form>
  );
}
