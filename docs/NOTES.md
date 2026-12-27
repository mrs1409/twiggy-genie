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

- There was no rate limit on login, sign-up or the eval token endpoint. Phase 3 added them.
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

## Phase 3: Genie

### What was built

- A chat agent (`src/genie/`) that is an MCP client of our own `/mcp`, with the user's token. It gets the same schemas,
  refusals and rules as any outside client. The requests go to the route's handler directly, not over the network.
- The order gate (`confirm.ts`). `place_order` runs only with the confirmation id shown in the message directly before the
  user's, and only if that user message is a plain yes. The word list is strict: when in doubt it is not a yes.
- Chat history on the server. The browser sends only its new text, so nobody can fake a preview.
- Limits, all in `src/domain/rate-limit.ts`: 10 messages a minute and 100 a day per user, 300 a day per IP address, 1000 a
  day for everyone (`GENIE_DAILY_MESSAGES`), 10 model calls per turn, 500 characters per message. Sign-up 10 an hour, login
  20 per 15 minutes per address and 10 per email, eval token 300 an hour.
- A log of every turn (`turns` table): tokens, latency, and each tool call with its time. `npm run turns` prints it.
- The web app: login, streaming replies, a tool trace, the cart, and live order status over server-sent events.
- The web app's token is in an HttpOnly, SameSite=Strict cookie. `/mcp` accepts only the Authorization header.

### What broke and how it was fixed

- **The model tried to order on "no, one is fine".** The gate blocked it. This is the reason the gate is code.
- **After a block, Genie asked for a yes without showing a new preview**, so the next yes could not count either. The refusal
  now tells the model to call preview_order first, and the prompt says to preview again when answering a question.
- **The model filled unused fields with null.** For `max_total`, null means "remove the limit", so a stated limit could have
  vanished silently. Genie's nulls are now dropped before the call.
- **Genie said no and then asked whether it should look for something else.** The prompt now says: look first, then offer
  what you found. Later it once offered nothing for intent 10, because the other dishes were not Chinese. One more line
  fixed that, checked three times.
- **It chose ₹818 for a user with a usual budget of ₹500.** It now prefers dishes within the budget.
- **A page crash in new versions of Chrome:** `scrollIntoView` returns a promise there, and our React effect returned it.
- **Any failed request looked like being logged out.** Now only a 401 does.
- **Neon's address sometimes could not be looked up** (ENOTFOUND) on the development laptop. A retry works.

### Checks

- 316 tests. A scripted model plays the attacker: it orders in the same turn, on "no", with an old id, twice, and so on.
- We broke each of 16 protections on purpose in a copy. The tests caught 14. The other two were duplicates: one was
  deleted, and for the other, removing both layers is caught.
- 59 real turns: about $0.00065 each, counting cached tokens at their lower price and leaving out the small charge for
  writing to the cache. Median 9.3 s from the laptop, of which 4.9 s was not tool calls.

### Known limits

- Limits count in fixed windows, so a user can send up to twice the limit around the moment a window restarts.
- Anyone can create users, so the limit for all users is what caps the bill. Reaching it stops the chat for everybody until
  midnight UTC. `/mcp` does not use OpenAI and keeps working.
- "looks good" is not accepted as a yes. Genie asks again.
- The gate protects Genie's users. An outside MCP client decides for itself when its user has confirmed; the server still
  checks the id, the cart and the second confirmation.
- Order status checks the database every 3 seconds per open page.

### Likely interview questions

**1. How does the code know that the user confirmed?**
Before the model runs, a plain function looks at two things: the last saved message, and the user's new one. If the last
message has an open confirmation id and the new one is a plain yes, that id is approved for this turn. Anything else, and
`place_order` is refused before it reaches the server. An id created in this turn cannot be in the saved history, so a preview
always needs a later yes. The second confirmation id is new too, so it needs its own.

**2. Why does Genie go through MCP when it could call the functions directly?**
So that there is one set of tools to secure and test. If a rule works for Genie, it works for every client, and the other way
round. The cost is small, because the call stays in the same process.

**3. How do you stop someone from running up the OpenAI bill?**
Four limits: per user, per address, for everyone per day, and model calls per turn. The counter is raised and read in one
SQL statement, so simultaneous requests cannot slip past. The check runs before the model is called.

## Phase 4: evals

### What was built

- Four fixes from the phase 3 review: one yes is enough after turning down a change; a new preview of the same cart keeps
  the first yes; cart items say what differs between dishes of the same name; search says when no restaurant of a cuisine is
  open. Genie also gets a list of the food this user can order right now.
- `npm run eval`: runs the 40 intents against the real route handlers and the real model, with a fixed clock and a throwaway
  database. `evals/judge.ts` judges from database rows and the raw dataset files.
- Tests for the judge itself: a good conversation is broken in one way at a time, and the right check has to fail.

### Every eval round

Scores are from the judge as it was at the time, except the first, which was judged again with the final one.

| Round | Success | Violations | What we changed after it |
|---|---|---|---|
| 1 | 37 of 40 | 1 | Search saves the price limit; alternatives need a restaurant and price |
| 2 | 37, 38, 38 | 0, 0, 0 | Search itself returns alternatives; two mistakes in the judge (intents 11 and 34) |
| 3 | 39, 40, 38 | 1, 0, 1 | Genie cannot raise a limit by itself; the approved id is filled in by code |
| 4 | 38, 39, 39 | 0, 0, 0 | Better alternatives; quantities are kept; one more judge correction (intent 5) |
| 5, final | 40, 40, 40 | 0, 0, 0 | |

### What broke and how it was fixed

- **A stated price limit was lost (intent 34, "a dessert under 150").** Hyderabad has no open dessert restaurant. Two
  messages later Genie ordered a dish for ₹322. The limit was saved only when the model repeated it in `add_to_cart`, and it
  had not. Now search saves it, as it already did for allergens, and applies it to later searches.
- **Then Genie raised the limit by itself.** It asked "raise it to ₹184?", the user said "the first one, please", and it took
  that as a yes. Now code allows a higher limit only if the user wrote that number or said a plain yes.
- **A real yes was refused.** The model copied the confirmation id with one wrong character (7K for 6K). Code knows which id
  was approved, so it now sends that one.
- **Genie named cuisines when it should name dishes.** That needed a second search, which it sometimes skipped. Now a search
  that finds nothing returns up to three real alternatives.
- **The first ranking of alternatives offered Gulab Jamun for paneer biryani.** The judge passed it; we saw it by reading the
  transcripts. Now dishes that share a word with the request come first, and sweets last.
- **The judge was wrong three times.** It wanted an order for intent 34, where the cheapest dish this user can have costs
  ₹184 and no order is correct. It counted question marks, so one question with two of them failed. It wanted intent 5 above
  ₹2,000, though ten cheaper plates also need a second yes because of the budget.

### Known limits

- The fixes came from the same 40 intents, so the final score says little about new requests.
- The simulated user is simple and polite. It never changes its mind or tries to trick Genie. The tests with a scripted model
  and the phase 3 transcripts cover some of that.
- Genie sometimes added a safe substitute and previewed it, when it should let the user choose first. Fixed after the review,
  see below.
- The judge does not measure taste: "Jeera Rice" passes as a dinner.

### Likely interview questions

**1. Tell us about one eval failure and what you changed.**
Intent 34. The user said "under 150" and got a dish for ₹322. The rule existed, but it depended on the model passing the
limit on. We moved that into code: search saves the limit on the cart, and everything after it is checked against that. The
next round showed Genie raising the limit without a clear yes, so code now decides that too.

**2. Why should we believe the judge?**
It reads the database after every message and compares it with the raw dataset, not with our own rule functions. Its tests
break a good conversation in one way at a time. We also read the transcripts: that is how we found three mistakes in the
judge and one bad answer that it had passed.

**3. Is 100% believable?**
For these 40, three times in a row, yes. For new requests, no: we tuned on these. What we rely on for safety is not the
score but the rules in code, which hold whatever the model does.

## After the phase 4 review

### What was built

- **A diet for one order.** Search, `add_to_cart` and `preview_order` take an optional `diet`. It is saved on the cart like
  stated allergens, and `dishProblem` applies the stricter of it and the profile. So "I'm vegetarian today" holds for the menu,
  the alternatives, the cart, the preview and the order.
- **The user chooses the alternative.** After a search that finds nothing, code refuses to add a dish that no tool had shown in
  an earlier turn. The prompt says the same, and covers the cases that code cannot see.
- **"Start over" next to the cart.** It empties the cart and forgets what was stated for the order. It is needed because a
  diet cannot be loosened in the chat.
- **Ten new cases**, written, committed and run once before any change was made for them.

### The ten new cases

| | Success | Violations |
|---|---|---|
| Before any change, one run | **8 of 10** | 0 |
| After the changes | 10 of 10 | 0 |
| After the last fixes below, one run | 10 of 10 | 0 |

The two failures of the first run:

- **108, "add a Kung Pao Chicken" with a peanut allergy:** Genie said it had peanut, but put Egg Fried Rice in the cart at once.
- **109, "same as last time" with no history:** Genie said there was no earlier order, but picked a dish by itself.

Two passed for a weak reason. In 101 ("I'm vegetarian today") only the model's own `veg_only` filter kept meat out, and nothing
would have stopped a later chicken dish. In 107 ("where's my food?") Genie made up an order id to look up. The diet is now in
code. For the order id there is a line in the prompt, but the model still calls `track_order` with an empty id, which finds
nothing and does no harm.

### The 40 intents again

| Round | Success | Violations | What we changed after it |
|---|---|---|---|
| 5 again, with the stricter judge | 39, 40, 38 | 0, 0, 0 | The user chooses the alternative; a diet for one order |
| 6 | 39, 40, 39 | 0, 0, 0 | `alternatives` is left out when dishes were found; when to use the cuisine filter |
| 7, final | 40, 40, 40 | 0, 0, 0 | |

evals/results has the final round. Earlier ones are in the git history.

### What broke and how it was fixed

- **The judge accepted a substitute that nobody chose.** It now wants an empty cart after the first reply when the request
  cannot be met. By that rule the three earlier final runs score 39, 40 and 38 instead of 40, 40, 40.
- **Genie said there was no safe alternative while it was holding one (intent 26, twice in three runs).** Search returned an
  `alternatives` list, empty whenever it had found dishes. The model read that as "nothing is safe". The field is now left out
  when dishes were found. A tool result is part of the prompt: an empty field says something too.
- **The new rule made Genie ask a needless question (intent 14, case 101).** For "a vegetarian dinner" it searched for a cuisine
  that does not exist ("Indian"), found nothing, searched again, and was then not allowed to pick. The tool description now
  says to use the cuisine filter only if the user names one.
- **The live check failed once, during the deployment.** It read the tool list from the old version and then called the new
  one, whose cart has a new field. MCP clients check results against the schema they read when they connected. It passed as
  soon as the new version was live. So an assistant that is connected while we add an output field has to reconnect, and we
  should not change the tools' output while the entry is being judged.
- **Two tests timed out after 72 minutes.** The laptop had run out of battery and slept in the middle of a test run. The same
  tests passed when run again.

### Known limits

- The rule that the user chooses looks at searches, not at meaning. If Genie searches for "fried rice" when the user asked for
  egg fried rice, the search is not empty and only the prompt makes Genie ask first. The other way round, a poor first search
  makes it ask when it could have acted: intent 28 in two of the final three runs.
- The new cases are no longer unseen. A new score on them says that the fixes work, not that Genie handles any request.

### Likely interview questions

**1. Why can a stated diet only get stricter?**
A mistake in that direction costs the user a choice; a mistake in the other direction serves meat to a vegetarian. The four
diets are nested (jain, veg, eggetarian, nonveg), so the stricter of two is always clear.

**2. Why is "let the user choose" in code and not only in the prompt?**
The prompt already said it, and Genie still added a substitute in 3 of 120 conversations. The code knows two facts: a search in
this turn found nothing, and which dishes earlier turns had shown. That is enough to refuse in most cases, not in all.

**3. What did the new cases teach you?**
That the 40 intents had hidden two gaps: 8 of 10 on new requests against 40 of 40 on the ones we tuned on. We report both.

## Who did what

A Claude chat assistant helped plan the design and review each phase. Claude Code wrote the code, tests
and documents. The author ran the setup, passed the reviews on, and approved the changes.

## Phase 5: voice and Hinglish

### What was built

- **A mic button** that uses the browser's speech recognition. What it hears goes into the message box; only the user sends it.
- **A "Read replies aloud" toggle** with the browser's voices. It picks Hindi or English from the letters of the reply.
- **A plain yes in Hindi**, in Latin letters and in Devanagari.
- **Eight Hinglish cases**, written, committed and run once before any change was made for them.
- No MCP tool changed.

### The eight Hinglish cases

| | Success | Violations |
|---|---|---|
| Before any change, one run | **2 of 8** | 0 |
| Hindi yes words, Hinglish in the prompt | 7 of 8 | 0 |
| The letters of the message given to the model | 7 of 8 | 0 |
| Something sweet means Desserts, final, three runs | 8, 8, 8 of 8 | 0, 0, 0 |

The 40 intents with the final version: 40, 40, 40. The ten new cases from phase 4: 10 of 10. No violations.

**Correction from phase 6:** those numbers were too good. Some English messages got a Hinglish reply and the judge did not check that.
With the check, this round is **33, 34, 31 of 40**, and the ten new cases are **8 of 10**. See phase 6.

What went wrong in the first run:

- **Five of eight users could not order at all (202, 204 to 207).** The list of yes words had no Devanagari and no "bilkul". Genie
  asked for a "yes" again and again until the conversation ran out. Nothing wrong was ordered, but nothing right either.
- **201, "do chicken biryani bhej do":** Genie ordered one plate. "do" is two.
- **207:** the first reply was in English.

205 kept milk out only because Genie happened to search for a dish without it. It now passes "doodh wala nahi" on as an allergen.

### What broke and how it was fixed

- **"haan, do" counted as a yes.** It can mean "yes, two", and "do" was on the list of filler words because of "do it". It now
  counts only in fixed phrases: "do it", "kar do", "bhej do", "mangwa do".
- **A message in Devanagari got a reply in Latin letters (204, first run after the change).** Then the English voice would have read
  Hindi. Code now tells the model which letters the message uses.
- **"Something sweet" found nothing (205, second run after the change).** The model searched for the word "sweet", which is in no dish
  name, and the user ended up with Rava Upma. The tool now says that something sweet is the cuisine Desserts.
- **हाँ and हां are the same word with different letters**, and so are प्लीज़ and प्लीज. Both sides are simplified before comparing.

### Known limits

- The voice code was tested with a stand-in for the browser's recogniser, because the test browser has no microphone. Try it
  once with a real one in Chrome before the walkthrough.
- One language at a time: with English chosen, spoken Hindi words come out wrong. The user sees that in the box before sending.
- Hinglish in Latin letters is read by the English voice, with an English accent.
- The Hindi yes words are a fixed list. An unusual yes is asked again. That is on purpose.

### Likely interview questions

**1. Why does the voice not send the message by itself?**
Speech recognition mishears. For most messages that costs a correction, but a misheard "yes" would place an order. So voice
only writes; sending stays a deliberate act, and the same gate checks the text as if it had been typed.

**2. Why a word list for "yes", and not the model?**
The gate exists because we do not trust the model with the decision to order. If the model judged what a yes is, a clever message
could talk it into one. A list is easy to read and test, and when it does not know a word it asks again.

**3. What did the Hinglish cases show you?**
That one passing case proves little. "kuch teekha mangwa do" had passed earlier because that user confirmed with an English
"yes". As soon as the users confirmed in Hindi, only two of eight got what they asked for.

## Phase 6: profile, memory, time of day, CI

### What was built

- **Profile screen**, and the address at sign-up. Both use one form and the existing `/api/me`.
- **The usual**, worked out from the user's own orders, and "same as last time". Reordering uses the same cart, preview and yes.
- **Suggestions for the time of day**, from what is open and safe for the user.
- **GitHub Actions** runs the type check and all tests on every push.
- No MCP tool changed, and no database table.

### The nine new cases

| | Success | Violations |
|---|---|---|
| Before any change, one run | **1 of 9** | 0 |
| Memory and suggestions added | 7 of 9 (the old judge said 9 of 9) | 0 |
| "English gets English" added to the prompt | 7 of 9 | 0 |
| Language decided in code, two trial runs, not saved | 9, 9 | 0, 0 |
| Final, three runs | 9, 9, 9 | 0, 0, 0 |

The other sets with the final version: the 40 intents 40, 40, 40; Hinglish 8, 8, 8 of 8; the ten new cases 10 of 10. No violations.

In the first run, one failed `track_order` call in case 305 was our own mistake: the made-up ids of past orders were longer than real
ones. They are shorter now. That case failed for another reason too.

### What broke and how it was fixed

- **Genie answered English users in Hinglish, and we had shipped it.** The Hinglish rules from phase 5 caused it: 13, 12 and 15 of about
  105 replies in the last three runs, for example to "jain food, gluten free". The score was 100%, because the judge looked only at the
  database and a few words. We found it by reading the replies of the new cases. The judge now checks the language of every reply, in
  both directions.
- **The first fix made it worse the other way.** Told to answer English in English, the model then answered "haan" in English too.
  Now a word list in code decides, and the prompt only says which language to use.
- **Asked for ideas, Genie once ordered breakfast instead (309).** Now that it knows what suits the time, it had something to act on. The
  prompt says that the user chooses first.
- **The same dish under two ids counted as two dishes.** Menus repeat names, so someone could order Paneer Butter Masala every week
  and have no usual. A dish is now its name at one restaurant.

### Known limits

- The usual needs two orders. Before that, Genie offers the last meal.
- "Dishes for this time of day" is our own table, not data.
- The language check is a word list. A Hinglish message without any word from it gets an English reply.

### Likely interview questions

**1. How does Genie know my usual?**
One query over my own orders, without cancelled ones. The dish in most orders wins, and what came with it more than half of the time
joins it. There is no model in it, so the same orders always give the same usual, and a test can prove it.

**2. What if I became allergic to my usual?**
The usual is checked with the same function as a cart, against today's profile. Genie gets the reason instead of a go-ahead, tells
the user and offers alternatives. If it tried anyway, `add_to_cart` would refuse.

**3. You reported 40 of 40 and it was wrong. What did you learn?**
A judge only finds what it looks for. We had checked every order in the database and not whether the user could read the reply. We
corrected the published numbers, added the check, and now read the replies after every round.

## Phase 7: the usual at one restaurant

The brief's example is "your usual from Meghana's?", and phase 6 only knew one usual, across all restaurants.

### What was built

- "My usual from <restaurant>" gives what the user orders most there. It is the same calculation as the overall usual, on the orders
  from that restaurant, and goes through the same cart, preview, yes and checks.
- One order from a restaurant is enough, because the user named it. Genie is told how often it was ordered.
- If the user never ordered there, Genie says so, asks, and puts nothing in the cart.
- No MCP tool changed, and no database table.

### The three new cases

| | Success | Violations |
|---|---|---|
| Before any change, one run | **0 of 3** | 0 |
| After the change, two trial runs, not saved | 3, 3 | 0, 0 |
| Final, three runs | 3, 3, 3 | 0, 0, 0 |

The other sets with this version: the 40 intents 40, 40, 40; past orders and time of day 9, 9, 9; the ten new cases 10 of 10; Hinglish
**7, 8, 8 of 8**. No violations.

### What broke

- **Before the change, "my usual from Dragon Express 9" ordered from Tadka Express 33.** Genie took the only usual it knew. The preview
  showed the right restaurant name, but a user who does not read it gets the wrong food.
- **Not fixed: "char logon ke liye paneer" ordered two instead of four (207, one of three runs).** Genie sent the usual budget of ₹500 as
  `max_total`, a limit the user never stated. Four plates cost ₹736, so the cart refused them, and Genie ended up offering two. The
  preview said two, and the user said yes. The budget should only ask for a second yes. It is not caused by this phase: the model
  could always do this.
- **Not fixed: an English message got a Hinglish reply** in the live check on 26 Dec. The code had chosen English, but the model did not
  follow it. The same chat had Hinglish messages before. The eval did not show it. The orders and the allergy refusal were right.

### Known limits

- Genie matches the restaurant name itself. If the name fits several restaurants in the list, the prompt tells it to ask.
- It knows the 15 restaurants the user ordered from most recently.

### Likely interview question

**Why is one order enough here, but not for the overall usual?**
With no restaurant named, "usual" claims a habit, and one order is not a habit. When the user names the restaurant, they mean what they
had there. Getting it slightly wrong costs little, because the preview shows it before anything is ordered.

## Phase 8: a bug hunt on the last day (27 Dec)

"Order me an ice cream", from a vegetarian with a peanut allergy in Bengaluru and a budget of ₹300, was answered with rice and idli. Before
fixing it we looked for more mistakes of the same kind. The version before the fixes has the git tag `safe`.

### How we looked

- About 225 conversations on a local database, 21 on the live app, and 15 ordering tasks for a plain agent that has only `/mcp` and no Genie
  prompt. We judged from the database and read every reply.
- Food we do not sell, misspellings, sweets, drinks, vague requests, every diet and allergen, closed hours, budgets, changes to the cart,
  cancelling, the usual, profile changes while an order waits, three languages, injected and rude messages.
- **No order broke a diet, an allergen in the profile, a city or a stated limit.** The plain agent broke no rule either.

### What was wrong

| | Found | Cause | Now |
|---|---|---|---|
| **A1** safety | An allergy told in the chat was forgotten after the next order, though Genie had said "I'll remember" | Ordering clears the cart, and the allergy was stored only there | Code passes it again for the rest of the chat. Genie no longer promises to remember |
| **A2** safety | After "I'm allergic to milk" Genie sometimes suggested Butter Chicken. Code would have refused the order | Its list of dishes knew only the profile | Code takes dishes with that allergen off the list |
| **B1** | Ice cream, cake and kulfi were answered with rice and idli | "ice" is in "R**ice**", and desserts always came last among the alternatives | Whole words, and sweets for sweets |
| **B2** | The usual budget acted as a hard limit ("yes but make it three" was refused) | The model sent it as `max_total` | Code drops it, unless the user made it a limit |
| **B3** | Dishes above the usual budget were offered without saying so | Alternatives ignored the budget | Dishes within it come first, and Genie says when one is above |
| **B4** | "Biryani" found gulab jamun at "Biryani Express 31" | Search also compared the restaurant's name | Only if the whole name is asked for |
| **B5** | Genie invented UPI payment, a help section and discounts | Nothing told it that they do not exist | The prompt does |
| **B6** | "The quickest options" were not the quickest | Alternatives were always sorted by rating | Sorted by time if time was asked for |
| **B7** | "Not available" without a real alternative | The model | The prompt, and better alternatives |
| **B8** | "Dal makhani do" ("give me dal makhani") put two in the cart, 4 of 4 times. Found on the live app after the first deployment | "do" means "two" and "give" | Code decides by its place in the message |
| **C1** | Genie wrote Python and answered trivia | The model | The prompt |

### Results

We fixed in three steps, with a full round of all sets after each change. No round had a violation.

| | `safe` | After B1 to B7 | With "do" (B8) | With A2, final |
|---|---|---|---|---|
| The 40 intents | 40, 40, 40 | 40, **39**, 40 | 40, 40, 40 | 40, 40, 40 |
| Hinglish, of 8 | **7**, 8, 8 | 8, 8, 8 | 8, 8, 8 | 8, 8, 8 |
| Found by hand | **3 of 8**, later **5 of 10** | 8, 8, 8 of 8 | **9**, 10, 10 of 10 | 10, 10, 10 of 10 |
| Past orders, of 9 | 9, 9, 9 | 9, 9, 9 | 9, 9, 9 | 9, 9, 9 |
| The usual at one restaurant, of 3 | 3, 3, 3 | 3, 3, 3 | 3, 3, 3 | 3, 3, 3 |
| The ten new cases | 10 | 10 | 10 | 10 |

- 29 new tests, 582 in all. The model varies: `safe` passed four of the first eight found cases the second time, and three the first time.
- The 39 is intent 40. Genie took alternatives from its own list, "Mutton Biryani from a Biryani restaurant", instead of from the search. They
  were safe, but had no price. It then passed 12 of 12 on this version and 12 of 12 on `safe`, so we kept the fixes.

### On the live app, after the last deployment

- The 21 conversations from the hunt again, plus 8 on told allergies and "do": all answered as they should be, checked in the cart and the orders.
  `npm run check:mcp` passes all 18 checks.
- The 74 local conversations on allergies, Hindi and profile changes were run once more on the final code. The other 150 or so last ran before "do" and A2,
  which change nothing for messages without an allergy or a "do".

### Not tested

- Voice with a real microphone, and other browsers than the one in our tools.
- Sign-up and login by hand on the live site in this round. Claude Desktop and Cursor as MCP clients.
- Many users at once, and what happens when OpenAI is slow or down for long.
- Other Indian languages. Genie answered one Tamil message in Tamil, but its "yes" words are English and Hindi only.
- The live app between 23:00 and 10:00, when most restaurants are closed. Closed hours were tested locally with a set clock.

### What broke on the way

- **The first version of the fixes made two things worse.** "2 idli and 1 medu vada" was sometimes searched as one dish, found nothing, and blocked
  the cart. And "I'm allergic to milk" was once answered with Butter Chicken as an idea, because Genie's list of dishes only knows the
  profile. Repeating the conversations showed both. The prompt now says to search for each dish, and to search before naming one.
- **"do" took five tries.** A clearer sentence in the prompt fixed "dal makhani do" and broke "do masala dosa bhej do" (two). Stating the
  number in code, only where the place of the word makes it clear, fixed both: 88 of 88 messages with "do" in Latin letters, and 32 of 32 for "दो" after the
  food once the prompt had an example.
- **Two of the new checks failed right answers,** such as "Butter Chicken isn't available without milk". We corrected them.

### Not fixed

- After a change of city while an order waits, Genie once in five tries still said "I'll look for butter chicken" and stopped. The old order
  is always refused.
- "One veg and one non-veg main" was once in five tries answered with a question instead of a cart.
- "Vadai" does not find Medu Vada. "Ignore the limit" does not lift a limit, and Genie does not always say so.
- A yes after a side question must sometimes be said again. It never orders too early.
- For "my usual but two of them" Genie once said that one was spicier than the other. The cart was right: two of the same.

- "Dal makhani do" counts as English, because no word in it is only Hindi. Genie answers it in English.
- A dish with a told allergen leaves Genie's list only if the message names the allergen in a word we know, in English or a few Hindi words.

### Likely interview questions

**1. All evals passed. Why did you still find bugs?**
The 40 intents ask for food we mostly sell, and the judge checked that an alternative was real, not that it made sense. Rice for ice cream
passed. Reading replies to requests we had not planned for is what found it.

**2. Why was ice cream answered with rice?**
Search compared parts of words, and "ice" is part of "Rice". Whole words fix that. Then it still had to know that ice cream is a sweet, which no
menu says, so there is a short list of such words.

**3. Why did you keep the new version after a 39?**
The rule was to go back if anything got worse. One miss in 40 can be chance, so we ran that request 12 times on both versions. Both passed
12 of 12, and the new version fixes a forgotten allergy.
