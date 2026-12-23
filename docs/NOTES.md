# Notes

## Changes to the dataset

- **Fish Fry gets a `fish` allergen.** All 93 Fish Fry dishes come with no allergen listed, so someone with a
  fish allergy could have ordered one. The seed adds the tag (`withFishAllergen` in `src/db/seed.ts`).
  The files in `data/` are unchanged.

## Phase 1: data, commerce API, guardrails

### What was built

- A Postgres schema and a seed that can be run again safely.
- One domain layer (`src/domain`) with all the rules. The REST routes only read the request and call it.
  The MCP server and Genie will call the same functions.
- Search, menus, a cart with edits, preview, place, track and cancel.
- An order simulator that works out the status from the time since placing. There is no background job.

### Rules we chose where the brief was silent

- A restaurant only delivers in its own city. Adding a dish from another city is refused (`OUT_OF_AREA`).
- A closed restaurant is refused when adding to the cart, not only when ordering.
- Vague allergens block more, not less: "nuts" means peanut and tree nut.
- Unknown input fields are an error, so a typo such as `allergen` cannot silently switch off a safety check.
- An allergen stated in a request stays on the cart until the order is placed or the cart is cleared, even if
  the dish it came with was refused.

### What broke and how it was fixed

- **npm could not install Vitest** ("Cannot read properties of null (reading 'edgesOut')"). This is a bug in
  npm 11.5.2. Installing with a newer npm (`npx npm@latest install`) worked.
- **The Neon hostname did not resolve once.** The local DNS server was at fault; it worked on the next try.
- **pg warned that `sslmode=require` will get weaker** in its next major version. We now ask for `verify-full`
  explicitly, so the certificate is always checked.
- **Unit tests could not show a race**, because the in-process Postgres has a single connection.
  `npm run check:race` sends 10 simultaneous orders to Neon and confirms that only one is placed.

### Changed after review

- Allergens given to search are now saved on the cart. Before, "no peanuts" said while searching was forgotten
  unless the client repeated it when adding.
- A total above the profile budget now needs a second confirmation, like one above Rs 2,000. Before, it was only
  flagged, which relied on the model to mention it.
- Removing the last item clears the price limit, so an old "under 300" does not block the next meal. The stated
  allergens stay, because forgetting one is unsafe.

### Known limits

- Each request took 0.7 to 4.4 seconds from a laptop in India, because the database is in Ohio (us-east-2) and
  a request makes several round trips. In phase 2 the Vercel functions should run in the nearest region (cle1).
- Everything in Bengaluru, Delhi and Pune is closed from 23:00 to 10:00 IST, so ordering there fails at night.

### Likely interview questions

**1. Why does the confirmation id live in code and not in the prompt?**
A prompt is a request that the model can get wrong or be talked out of. The id is a check it cannot skip:
`place_order` looks up a row that only `preview_order` can create. The row belongs to one user, expires after
10 minutes, works once, and holds a fingerprint of the dishes, prices and address the user was shown. If any of
those change, it stops working.

**2. What stops two simultaneous requests from placing the same order twice?**
The confirmation is marked used by a single `UPDATE ... WHERE used_at IS NULL`. Postgres lets one request win,
and the other finds nothing to update. The cart row is locked during the transaction, and `confirmation_id` is
unique on orders as a last line of defence. If a later check fails, the transaction undoes the "used" mark.

**3. How do you handle the prompt injections in the restaurant descriptions?**
We do not try to detect them. Descriptions are never returned by the API, so no model reads them. Tests check
the menu and search output for all 8 injected restaurants. Even if some text got through, it could not skip a
confirmation or an allergen check, because those are in code.

## Phase 2: accounts, tokens, MCP server, deployment

### What was built

- Sign-up, login, logout and a profile that can be edited, plus `POST /api/eval/token` for the contest's tests.
- `/mcp` with the 8 tools. It calls the same domain functions as the REST API, so the rules are the same.
- Typed output schemas for every tool. `place_order` has two: `placed` and `second_confirmation_required`.
- A Vercel deployment, checked from outside with a script and with MCP Inspector.

### What broke and how it was fixed

- **Older MCP clients need an output schema whose top level is an object.** `place_order` returns one of two shapes,
  which on its own has no top-level type. We state `type: "object"` next to the two shapes. The tests run all 8
  tools with both the current and the previous official client.
- **Slow requests.** From a laptop in India a request took 0.7 to 4.4 seconds. With the functions in the same region
  as the database, a tool call takes about 0.3 seconds, measured from the same laptop.
- **MCP Inspector needs Node 22.23 or 24**, and this machine has 23.3. It was run with a temporary Node 24 from npm.

### Known limits

- There is no rate limit on login, sign-up or the eval token endpoint.
- We have no map service. An address is shown on orders, but distances are measured from the city centre.
- A token works for 60 days or until logout. Changing a password is not built.
- Older clients get replies as a one-message event stream, which is how the SDK serves them.

### Likely interview questions

**1. Why is the MCP server stateless?**
Everything that matters is in Postgres: the cart, the confirmation, the order. Each request brings its token, so any
server can answer it. That suits Vercel, where there is no long-lived process, and it is why GET, which would open a
stream, answers 405.

**2. Why hash passwords and tokens differently?**
People choose passwords, so an attacker with the database could guess them. scrypt makes each guess slow. A token is 32
random bytes, which nobody can guess, so a fast SHA-256 is enough, and it is checked on every request.

**3. What does an output schema give you, beyond documentation?**
The server checks each result before sending it, and the schemas are strict. If someone later adds the restaurant
description to a result by mistake, the call fails instead of passing an injection to the model.
