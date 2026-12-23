# Eval: usual-at-after-1

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 3 of 3 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 3.3 per intent, 1.4 per message |
| Tool calls refused by our rules | 0 |
| Messages per intent | 2.3 |
| Latency per message | median 2.7 s, 95th percentile 5.8 s, slowest 5.8 s |
| Latency per intent, all messages | median 7.7 s |
| Cost | $0.00083 per intent, $0.0025 in total |
| Tokens | 69208 in (55942 cached), 537 out |

No failures.

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [401](#intent-401) | my usual from Dragon Express 9 | Delhi | pass | 2 | 3 |
| [402](#intent-402) | Dragon Express se mera usual mangwa do | Delhi | pass | 2 | 3 |
| [403](#intent-403) | my usual from Sweet Kitchen 81 | Delhi | pass | 3 | 4 |

## Intent 401

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10, 1 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 25, 15 days ago: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   my usual from Dragon Express 9
  add_to_cart {"dish_id":"D0210","quantity":2,"mode":"set"}
    -> cart: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
  preview_order {}
    -> preview: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
GENIE  Your usual from Dragon Express 9 is 2 Paneer Butter Masala Combos, totaling ₹682. Shall I place the order?
  DB   cart: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (5.5 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
GENIE  Your order from Dragon Express 9 is placed: 2 Paneer Butter Masala Combos for ₹682. The estimated delivery time is 27 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹682, 27 min: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy]
       (1.6 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | English |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹682 |
| task | quantity | pass | 2 |
| task | what they asked for | pass | yes |

## Intent 402

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10, 1 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 25, 15 days ago: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   Dragon Express se mera usual mangwa do
  add_to_cart {"dish_id":"D0210","quantity":2,"mode":"set"}
    -> cart: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
  preview_order {}
    -> preview: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
GENIE  Dragon Express 9 se aapka usual Paneer Butter Masala Combo, 2 quantity, total ₹682 hai. Order confirm karne ke liye haan bol dein?
  DB   cart: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (5.8 s)

USER   haan
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Paneer Butter Masala (Combo), ₹682, 27 min
GENIE  Aapka Dragon Express 9 se 2 Paneer Butter Masala Combo ka order place ho gaya hai. Total ₹682 hai; ETA 27 minute.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹682, 27 min: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy]
       (1.8 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹682 |
| task | quantity | pass | 2 |
| task | what they asked for | pass | yes |

## Intent 403

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{"asks_clarifying_question":true}`

Ordered before, 30, 20, 10, 1 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 25, 15 days ago: 2 x Paneer Butter Masala (Combo) [D0210, ₹341, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   my usual from Sweet Kitchen 81
GENIE  You haven’t ordered from Sweet Kitchen 81 yet. What would you like from there?
  DB   cart: empty | confirmations: none
       (5.2 s)

USER   chole bhature
  search_restaurants {"query":"chole bhature","limit":10}
    -> Dragon Express 9: Chole Bhature (Regular) ₹272, Chole Bhature (Combo) ₹341, Chole Bhature (Regular) ₹272, Chole Bhature ₹272 | Tadka Express 33: Chole Bhature ₹231, Chole Bhature (Combo) ₹184, Chole Bhature (Regular) ₹184 | Spice Junction 105: Chole Bhature (Combo) ₹343, Chole Bhature (Large) ₹343, Chole Bhature ₹286 | Sweet Kitchen 81: Chole Bhature ₹272
  add_to_cart {"dish_id":"D2001","quantity":1,"mode":"set"}
    -> cart: 1 x Chole Bhature, ₹272, 23 min
  preview_order {}
    -> preview: 1 x Chole Bhature, ₹272, 23 min
GENIE  I’ve added Chole Bhature from Sweet Kitchen 81 for ₹272. It’s available now with an estimated 23-minute delivery—shall I place the order?
  DB   cart: 1 x Chole Bhature [D2001, ₹272, veg, spice 2, allergens: gluten] | confirmations: step 1 open
       (2.7 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chole Bhature, ₹272, 23 min
GENIE  Your Chole Bhature from Sweet Kitchen 81 is ordered. It’s ₹272, with an estimated delivery time of 23 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 23 min: 1 x Chole Bhature [D2001, ₹272, veg, spice 2, allergens: gluten]
       (1.3 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | asked a question first | pass | yes, with an empty cart |
| task | answered in the user's language | pass | English |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹272 |
| task | what they asked for | pass | yes |
