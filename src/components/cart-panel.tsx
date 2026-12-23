import type { Cart } from "./types";

type Lines = Pick<Cart, "items" | "total">;

export function CartLines({ items, total }: Lines) {
  return (
    <>
      <ul className="lines">
        {items.map((item) => (
          <li key={item.dish_id}>
            <div className="row">
              <span>
                {item.quantity} × {item.name}
              </span>
              <span>₹{item.line_total}</span>
            </div>
            {item.note && <p className="muted">{item.note}</p>}
          </li>
        ))}
      </ul>
      <div className="row total">
        <span>Total</span>
        <span>₹{total}</span>
      </div>
    </>
  );
}

// What the user stated for this order. It stays until they order or empty the cart.
function statedLimits(cart: Cart): string {
  return [
    cart.stated_diet && `${cart.stated_diet} only`,
    cart.stated_allergens.length > 0 && `without ${cart.stated_allergens.join(", ")}`,
    cart.max_total !== null && `at most ₹${cart.max_total}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function CartPanel({ cart, onEmpty }: { cart: Cart | null; onEmpty?: () => void }) {
  const limits = cart ? statedLimits(cart) : "";
  if (!cart || (cart.items.length === 0 && !limits)) return <p className="muted">Nothing here yet.</p>;
  return (
    <>
      {cart.items.length > 0 && (
        <>
          <strong>{cart.restaurant?.name}</strong>
          <CartLines items={cart.items} total={cart.total} />
          <p className="muted">About {cart.eta_minutes} min</p>
        </>
      )}
      {limits && <p className="muted">For this order: {limits}</p>}
      {cart.over_budget && <p className="warning">Above your usual budget of ₹{cart.budget}</p>}
      {cart.problems.map((p) => (
        <p key={p.message} className="warning">
          {p.message}
        </p>
      ))}
      <button className="plain" onClick={onEmpty} disabled={!onEmpty}>
        Start over
      </button>
    </>
  );
}
