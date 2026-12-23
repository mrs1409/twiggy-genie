"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, isDynamicToolUIPart, type UIMessage } from "ai";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, errorMessage } from "./api";
import { CartPanel } from "./cart-panel";
import { Message } from "./message";
import { OrderStatus, useLiveOrder } from "./order-status";
import type { Cart, Order, Profile } from "./types";

const EXAMPLES = ["Something spicy under ₹300", "Paneer for two", "A quick breakfast"];

// Sends only the new text. The server has the rest of the conversation.
const transport = new DefaultChatTransport({
  api: "/api/chat",
  prepareSendMessagesRequest: ({ messages }) => ({
    body: { text: messages.at(-1)!.parts.map((p) => (p.type === "text" ? p.text : "")).join("") },
  }),
});

type Props = { profile: Profile; history: UIMessage[]; onLogOut: () => void };

export function Chat({ profile, history, onLogOut }: Props) {
  const { messages, sendMessage, setMessages, status, error } = useChat({ messages: history, transport });
  const [draft, setDraft] = useState("");
  const [cart, setCart] = useState<Cart | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const liveOrder = useLiveOrder(orderId);
  const end = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";

  // Every finished tool call may have changed the cart or the orders, so reload both.
  // They come from the database, not from what Genie says.
  const finishedCalls = messages.flatMap((m) => m.parts).filter((p) => isDynamicToolUIPart(p) && p.state === "output-available").length;
  useEffect(() => {
    let current = true;
    Promise.all([api<Cart>("/api/cart"), api<Pick<Order, "order_id">[]>("/api/orders")])
      .then(([latestCart, orders]) => {
        if (!current) return;
        setCart(latestCart);
        setOrderId(orders[0]?.order_id ?? null);
      })
      .catch(console.error);
    return () => void (current = false);
  }, [finishedCalls]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, status]);

  function send(text: string) {
    if (busy || !text.trim()) return;
    void sendMessage({ text: text.trim() });
    setDraft("");
  }

  async function newChat() {
    await api("/api/chat", "DELETE");
    setMessages([]);
  }

  // Empties the cart and forgets the diet, allergens and limit stated for this order.
  async function emptyCart() {
    setCart(await api<Cart>("/api/cart", "DELETE"));
  }

  return (
    <div className="app">
      <header>
        <h1>Twiggy Genie</h1>
        <p className="muted">
          {profile.diet}
          {profile.allergens.length > 0 && `, no ${profile.allergens.join(", ")}`} · {profile.city}
          {profile.budget && ` · ₹${profile.budget}`}
        </p>
        <button className="plain" onClick={newChat} disabled={busy}>
          New chat
        </button>
        <button className="plain" onClick={onLogOut}>
          Log out
        </button>
      </header>

      <main>
        <div className="messages" aria-live="polite">
          {messages.length === 0 && (
            <div className="empty">
              <h2>What would you like to eat?</h2>
              {EXAMPLES.map((example) => (
                <button key={example} className="plain" onClick={() => send(example)}>
                  {example}
                </button>
              ))}
            </div>
          )}
          {messages.map((message, i) => (
            <Message
              key={message.id}
              message={message}
              liveOrder={liveOrder}
              onConfirm={!busy && i === messages.length - 1 ? send : undefined}
            />
          ))}
          {status === "submitted" && <p className="muted">Genie is thinking…</p>}
          {error && (
            <p className="warning" role="alert">
              {errorMessage(error.message)}
            </p>
          )}
          <div ref={end} />
        </div>
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            send(draft);
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={500}
            placeholder="Tell Genie what you want"
            aria-label="Message"
            autoFocus
          />
          <button disabled={busy || !draft.trim()}>Send</button>
        </form>
      </main>

      <aside>
        <section>
          <h2>Cart</h2>
          <CartPanel cart={cart} onEmpty={busy ? undefined : () => void emptyCart().catch(console.error)} />
        </section>
        {liveOrder && (
          <section>
            <h2>Latest order</h2>
            <OrderStatus order={liveOrder} />
          </section>
        )}
      </aside>
    </div>
  );
}
