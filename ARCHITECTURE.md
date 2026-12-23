# Architecture

One Next.js app on Vercel, one Postgres database on Neon.

```mermaid
flowchart LR
  Browser[Web app] -->|cookie| API[REST and chat routes]
  Assistant[Claude, Cursor, any MCP client] -->|bearer token| MCP["/mcp"]
  API --> Genie[Genie agent]
  Genie -->|MCP, user's token| MCP
  Genie --> LLM[OpenAI model]
  API --> Domain[Domain layer: all rules]
  MCP --> Domain
  Domain --> DB[(Postgres)]
```

| Folder | What is in it |
|---|---|
| `src/domain` | Every business and safety rule: search, cart, confirmations, orders, limits |
| `src/mcp`, `src/app/mcp` | The 8 tools, as thin wrappers with typed input and output |
| `src/genie` | The agent: prompt, order gate, history, one turn |
| `src/app/api` | REST routes, chat, order status stream, sign-up and login |
| `src/db` | Schema and seed |
| `evals`, `tests`, `scripts` | Eval, tests, and checks for a deployment |

## The main decisions

**All rules live in one layer.** REST, MCP and Genie call the same functions, so a rule cannot be missing on one path. The
model can ask for anything; the domain layer decides. A dish is checked when it is added, at the preview, and again when the
order is placed.

**The confirmation id lives in code.** `preview_order` stores an id bound to the user and to a hash of the cart: dishes,
quantities, prices, address and limits. It lasts 10 minutes and works once. If anything changes, the id is worthless. Above
₹2,000 or the user's budget, `place_order` returns a second id and orders only with that one. A prompt can be talked around;
a missing row in the database cannot.

**Genie has a second gate.** An MCP client could call preview and place in one go. For Genie, code reads the stored
conversation: an order goes through only if the message directly before the user's shows an open preview and the user's
message is a plain yes. "Yes, but make it two" is not one. The id sent is the approved one, not the one the model typed.

**Genie is an ordinary MCP client.** It has no private tools. The calls go to the route's handler in the same process, which
saves a network trip.

**Ask or act.** If the message has anything to search on, Genie searches, picks, and shows a preview, since nothing is
ordered without a yes. It asks one question only when there is nothing to search on ("something nice", or "make it two" with
an empty cart).

**Limits that the user states are kept on the cart.** Allergens can only be added. Genie can raise a price limit only to a
number the user wrote, or after a plain yes.

**Restaurant descriptions never leave the database.** Eight of them contain prompt injections. No API or tool returns them,
and strict output schemas turn a leak into an error. Names are passed on as data.

**Order status is computed, not stored.** It follows from the time since the order was placed, so there is no background job
that could stop. The web app gets changes over server-sent events.

**The OpenAI bill is capped.** Messages are limited per user, per address and for everyone per day, and model calls per turn.
Counting is one SQL statement, so simultaneous requests cannot slip past.

**Passwords and tokens are stored only as hashes** (scrypt, SHA-256). The web app's token is in an HttpOnly, SameSite=Strict
cookie. `/mcp` accepts only the Authorization header.

## Known limits

- The gate on "yes" protects Genie's users. Another MCP client decides for itself when its user agreed.
- Search reads one city, about 500 dishes, and filters in code, to reuse the same rule functions. A bigger catalogue would
  need the filters in SQL.
- One conversation and one cart per user.
- When the daily message limit for everyone is reached, the chat stops until midnight UTC. `/mcp` keeps working.
