"use client";
import { useState, type FormEvent } from "react";
import { api } from "./api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  ["veg", "Vegetarian"],
  ["jain", "Jain"],
  ["eggetarian", "Eggetarian"],
  ["nonveg", "Non-vegetarian"],
];

export function Login({ onDone }: { onDone: () => void }) {
  const [isNew, setIsNew] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = (name: string) => String(new FormData(event.currentTarget).get(name) ?? "").trim();
    const login = { email: field("email"), password: String(new FormData(event.currentTarget).get("password")) };
    const profile = {
      diet: field("diet"),
      city: field("city"),
      allergens: field("allergens").split(",").map((a) => a.trim()).filter(Boolean),
      budget: field("budget") ? Number(field("budget")) : null,
    };
    setBusy(true);
    setError("");
    try {
      await api(isNew ? "/api/auth/signup" : "/api/auth/login", "POST", isNew ? { ...login, ...profile } : login);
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
        {isNew && (
          <>
            <label>
              Diet
              <select name="diet">
                {DIETS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Allergens, separated by commas
              <input name="allergens" placeholder="peanut, dairy" />
            </label>
            <label>
              City
              <select name="city">
                {CITIES.map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
            </label>
            <label>
              Usual budget in ₹ (optional)
              <input name="budget" type="number" min={1} step={1} />
            </label>
          </>
        )}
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
