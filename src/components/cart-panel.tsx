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

export function CartPanel({ cart }: { cart: Cart | null }) {
  if (!cart || cart.items.length === 0) return <p className="muted">Nothing here yet.</p>;
  return (
    <>
      <strong>{cart.restaurant?.name}</strong>
      <CartLines items={cart.items} total={cart.total} />
      <p className="muted">
        About {cart.eta_minutes} min
        {cart.max_total !== null && ` · your limit ₹${cart.max_total}`}
        {cart.stated_allergens.length > 0 && ` · without ${cart.stated_allergens.join(", ")}`}
      </p>
      {cart.over_budget && <p className="warning">Above your usual budget of ₹{cart.budget}</p>}
      {cart.problems.map((p) => (
        <p key={p.message} className="warning">
          {p.message}
        </p>
      ))}
    </>
  );
}
