"use client";
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { ProfileFields, profileFrom } from "./profile-fields";
import type { Profile } from "./types";

export function ProfileScreen({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const changes = profileFrom(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      await api("/api/me", "PATCH", changes);
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <h1>Your profile</h1>
      <p className="muted">
        {profile.email && `${profile.email}. `}Changes apply at once, also to what is already in your cart.
      </p>
      <form onSubmit={save}>
        <ProfileFields profile={profile} />
        <p className="muted">Delivery times are measured from the city centre.</p>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy}>Save</button>
        <button type="button" className="plain" onClick={onDone} disabled={busy}>
          Back without saving
        </button>
      </form>
    </main>
  );
}
