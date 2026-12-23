"use client";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/components/api";
import { Chat } from "@/components/chat";
import { Login } from "@/components/login";
import type { Profile } from "@/components/types";

type State = "loading" | "failed" | "logged-out" | { profile: Profile; history: UIMessage[] };

export default function Home() {
  const [state, setState] = useState<State>("loading");

  const load = useCallback(async () => {
    try {
      const [profile, { messages }] = await Promise.all([
        api<Profile>("/api/me"),
        api<{ messages: UIMessage[] }>("/api/chat"),
      ]);
      setState({ profile, history: messages });
    } catch (error) {
      setState(error instanceof ApiError && error.status === 401 ? "logged-out" : "failed");
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (state === "loading") return <p className="loading muted">Loading…</p>;
  if (state === "failed") {
    return (
      <p className="loading">
        Twiggy could not be reached. <button onClick={load}>Try again</button>
      </p>
    );
  }
  if (state === "logged-out") return <Login onDone={load} />;
  const logOut = async () => {
    await api("/api/auth/logout", "POST");
    setState("logged-out");
  };
  return <Chat {...state} onLogOut={logOut} />;
}
