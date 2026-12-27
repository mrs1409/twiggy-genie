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

## Data model

Twelve tables, defined in `src/db/schema.ts`.

```mermaid
erDiagram
  users ||--o{ api_tokens : "logs in with"
  users ||--o| carts : has
  users ||--o{ confirmations : gets
  users ||--o{ orders : places
  users ||--o{ chat_messages : writes
  users ||--o{ turns : "is logged in"
  restaurants ||--o{ dishes : offers
  carts ||--o{ cart_items : contains
  dishes ||--o{ cart_items : "is in"
  confirmations ||--o| orders : allows
  restaurants ||--o{ orders : receives
  orders ||--|{ order_items : contains
  dishes ||--o{ order_items : "is in"
```

| Tables | What they hold |
|---|---|
| `users`, `api_tokens` | The account with its food profile. Passwords and tokens only as hashes |
| `restaurants`, `dishes` | The dataset, with its own ids (R001, D0001). Prices are whole rupees |
| `carts`, `cart_items` | One cart per user, from one restaurant, plus what the user stated for this order: allergens, diet, price limit |
| `confirmations` | One row per preview, and one for each second confirmation: the user, a hash of the cart, step 1 or 2, when it expires and when it was used |
| `orders`, `order_items` | What was ordered. Name and price are copied, so an old order stays the same when the menu changes |
| `chat_messages`, `turns` | Genie's conversation, and a log of tokens, time and tool calls without any text |
| `rate_limits` | One counter per limit and user, address or email, under a hashed key |

- **Everything personal belongs to one user.** Carts, confirmations, orders and messages carry a `user_id`, which comes from the token and
  never from the request.
- **The database backs up the code:** one cart per user, no quantity below 1, and no two orders with the same confirmation id.
- **Some things are not stored, because they can be computed:** the order's status, the usual and the delivery time in a search.

## The main decisions

**All rules live in one layer.** REST, MCP and Genie call the same functions, so a rule cannot be missing on one path. The
model can ask for anything; the domain layer decides. A dish is checked when it is added, at the preview, and again when the
order is placed.

**The confirmation id lives in code.** `preview_order` stores an id bound to the user and to a hash of the cart: dishes,
quantities, prices and address. It lasts 10 minutes and works once. If any of these change, the id is worthless. Diet,
allergens and the price limit are not in the hash, because they are checked again when the order is placed. Above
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

**The user chooses the alternative.** When a search finds nothing, it returns up to three real alternatives. For the rest of
that turn, code refuses to add a dish that no tool had shown in an earlier turn. So Genie has to offer and wait. If Genie
searches for something wider than the request and finds that, only the prompt tells it to ask.

**What the user states for one order is kept on the cart.** Allergens can only be added. A diet ("I'm vegetarian today") can
only make the profile diet stricter, never looser. Genie can raise a price limit only to a number the user wrote, or after a
plain yes. All of it ends when the order is placed, or when the user presses "Start over".

**The usual is computed, not learned.** `src/domain/memory.ts` reads the user's own uncancelled orders. The usual is the dish in most
of them, at least two, with whatever came with it more than half of the time. There is no extra table and no model involved, so it
is always up to date and easy to explain. The result goes through the same function that checks a cart, with today's profile and
clock, and Genie is told either the dish ids or the reason it cannot be ordered. Reordering is an ordinary `add_to_cart`, so even
if Genie ignored that, the cart would refuse.

**The usual at one restaurant is the same calculation** on the orders from that restaurant only. Genie gets the whole list and matches
the name in the message to it, so a name without its number works too.

**Suggestions for the time of day are a table** in `src/domain/meal-time.ts`, filtered by what is open and safe for the user now.

**The language of a reply is decided in code** (`src/genie/language.ts`). Left to itself, the model answered some English messages in
Hinglish, and after a prompt fix some Hinglish ones in English.

**The profile can change while an order waits for a yes.** The address is part of the confirmation's hash, and diet, allergens and city
are checked again when ordering. So the old yes stops working and Genie shows a new preview.

**Voice only fills the box.** The browser turns speech into text and the user presses Send. The server cannot tell voice from
typing, so every rule above holds for both.

**A Hindi yes is a list of words too.** The gate compares every word with a fixed list, in both alphabets. "do" also means two, so
it counts only inside phrases such as "kar do".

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
- The rule that the user chooses is also Genie's only. It looks at searches, not at meaning: if Genie's first search was a
  poor one, it asks a question that was not needed.
- An allergy told in the chat is found by a few words, such as "allergic", in the last 20 messages. Genie then passes on every allergen
  it used before. An allergy told in other words holds for one order only.
- The words for sweets that are not on any menu, such as ice cream, are a short list in `catalog.ts`.
- A diet stated by mistake cannot be loosened in the chat. "Start over" next to the cart clears it.
- One conversation and one cart per user.
- The usual and the time-of-day suggestions are only in Genie. The brief fixes the MCP tools, so other clients cannot ask for them.
- The overall usual needs two orders of the same dish. At one restaurant a single order is enough, and Genie is told to say so.
- Genie knows the usual at the 15 restaurants the user ordered from most recently.
- There is no map service: the address is text for the rider, and delivery times are measured from the city centre.
- When the daily message limit for everyone is reached, the chat stops until midnight UTC. `/mcp` keeps working.
