"use client";
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { ProfileFields, profileFrom } from "./profile-fields";

export function Login({ onDone }: { onDone: () => void }) {
  const [isNew, setIsNew] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const login = { email: String(form.get("email")).trim(), password: String(form.get("password")) };
    setBusy(true);
    setError("");
    try {
      await api(isNew ? "/api/auth/signup" : "/api/auth/login", "POST", isNew ? { ...login, ...profileFrom(form) } : login);
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>Twiggy Genie</h1>
      <p className="muted">Order food by chatting. Genie keeps to your diet, allergens and budget.</p>
      <form onSubmit={submit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={isNew ? "new-password" : "current-password"}
            minLength={isNew ? 8 : undefined}
            required
          />
        </label>
        {isNew && <ProfileFields />}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy}>{isNew ? "Create account" : "Log in"}</button>
      </form>
      <button className="plain" onClick={() => setIsNew(!isNew)}>
        {isNew ? "I already have an account" : "Create an account"}
      </button>
    </main>
  );
}
