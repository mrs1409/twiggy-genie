import { isDynamicToolUIPart, isTextUIPart, type DynamicToolUIPart, type UIMessage } from "ai";
import { CartLines } from "./cart-panel";
import { OrderStatus } from "./order-status";
import { describeToolCall } from "./trace";
import type { Order, Placed, Preview } from "./types";

type Props = {
  message: UIMessage;
  liveOrder: Order | null;
  // Set only for the newest message, because only that one can still be confirmed.
  onConfirm?: (text: string) => void;
};

export function Message({ message, liveOrder, onConfirm }: Props) {
  const text = message.parts.filter(isTextUIPart).map((p) => p.text).join("\n").trim();
  if (message.role === "user") return <div className="bubble user">{text}</div>;

  const calls = message.parts.filter(isDynamicToolUIPart);
  const preview = lastResult<Preview>(calls, "preview_order");
  const placed = lastResult<Placed>(calls, "place_order");
  return (
    <div className="answer">
      <Trace calls={calls} />
      {text && <div className="bubble genie">{text}</div>}
      {/* The preview card comes from the tool result, not from what the model writes. */}
      {preview && !placed && (
        <section className="card" aria-label="Order preview">
          <strong>{preview.restaurant?.name}</strong>
          <CartLines items={preview.items} total={preview.total} />
          <p className="muted">
            About {preview.eta_minutes} min · to {preview.delivery_address}
          </p>
          {preview.over_budget && <p className="warning">Above your usual budget of ₹{preview.budget}</p>}
          {onConfirm && <button onClick={() => onConfirm("Yes, place the order")}>Yes, place the order</button>}
        </section>
      )}
      {placed?.result === "second_confirmation_required" && (
        <section className="card alert" aria-label="Second confirmation">
          <strong>Not ordered yet: ₹{placed.total} needs a second yes</strong>
          {onConfirm && <button onClick={() => onConfirm("Yes, I am sure")}>Yes, I am sure</button>}
        </section>
      )}
      {placed?.result === "placed" && (
        <section className="card" aria-label="Order status">
          <OrderStatus order={liveOrder?.order_id === placed.order.order_id ? liveOrder : placed.order} />
        </section>
      )}
    </div>
  );
}

function lastResult<T>(calls: DynamicToolUIPart[], tool: string): T | null {
  const done = calls.filter((c) => c.toolName === tool && c.state === "output-available" && !("isError" in (c.output as object)));
  return (done.at(-1)?.output as T) ?? null;
}

const MARK = { running: "…", done: "✓", refused: "✕" };

// What Genie did, one readable line per tool call. Each opens to the raw data.
function Trace({ calls }: { calls: DynamicToolUIPart[] }) {
  if (calls.length === 0) return null;
  return (
    <ol className="trace" aria-label="What Genie did">
      {calls.map((call) => {
        const { status, text } = describeToolCall(call);
        return (
          <li key={call.toolCallId} className={status}>
            <details>
              <summary>
                <span aria-hidden>{MARK[status]}</span> {text}
              </summary>
              <pre>{`${call.toolName}\n${JSON.stringify({ input: call.input, output: call.output }, null, 2)}`}</pre>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
