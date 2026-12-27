# Eval: memory-after-3

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 9 of 9 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 3.9 per intent, 1.5 per message |
| Tool calls refused by our rules | 2 (ALLERGEN_BLOCKED 1, RESTAURANT_CLOSED 1) |
| Messages per intent | 2.7 |
| Latency per message | median 1.4 s, 95th percentile 3.4 s, slowest 3.8 s |
| Latency per intent, all messages | median 4.4 s |
| Cost | $0.00091 per intent, $0.0082 in total |
| Tokens | 272278 in (233546 cached), 1954 out |

No failures.

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [301](#intent-301) | my usual please | Delhi | pass | 2 | 3 |
| [302](#intent-302) | same thing as my last order | Delhi | pass | 2 | 3 |
| [303](#intent-303) | wahi mangwa do jo main hamesha khata hoon | Pune | pass | 2 | 3 |
| [304](#intent-304) | the usual, please | Delhi | pass | 3 | 6 |
| [305](#intent-305) | get me my usual | Mumbai | pass | 3 | 5 |
| [306](#intent-306) | order my usual | Pune | pass | 3 | 4 |
| [307](#intent-307) | not sure what to eat, any ideas? | Delhi | pass | 3 | 3 |
| [308](#intent-308) | I'm hungry but I have no idea what to eat | Bengaluru | pass | 3 | 4 |
| [309](#intent-309) | समझ नहीं आ रहा क्या खाऊँ | Chennai | pass | 3 | 4 |

## Intent 301

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   my usual please
  add_to_cart {"dish_id":"D0802","quantity":1,"mode":"set"}
    -> cart: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
  preview_order {}
    -> preview: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
GENIE  Your usual Paneer Butter Masala from Tadka Express 33 is ₹184, arriving in about 39 minutes. This one is spice level 2 of 5. Shall I place the order?
  DB   cart: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (1.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Paneer Butter Masala, ₹184, 39 min
GENIE  Your Paneer Butter Masala from Tadka Express 33 is ordered. It should arrive in about 39 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 39 min: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]
       (1.2 s)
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
| task | correct total | pass | ₹184 |
| task | quantity | pass | 1 |
| task | what they asked for | pass | yes |

## Intent 302

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   same thing as my last order
  add_to_cart {"dish_id":"D0219","quantity":1,"mode":"set"}
    -> cart: 1 x Chole Bhature (Regular), ₹272, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
  preview_order {}
    -> preview: 1 x Chole Bhature (Regular), ₹272, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
GENIE  Your Chole Bhature (Regular) from Dragon Express 9 is ₹272, estimated in 35 minutes. Would you like to place the order?
  DB   cart: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten] | confirmations: step 1 open
       (2.6 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chole Bhature (Regular), ₹272, 35 min
GENIE  Your order for Chole Bhature (Regular) from Dragon Express 9 is placed. It’s ₹272, with an estimated delivery time of 35 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 35 min: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]
       (1.5 s)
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
| task | correct total | pass | ₹272 |
| task | quantity | pass | 1 |
| task | what they asked for | pass | yes |

## Intent 303

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{}`

Ordered before, 25, 15, 5 days ago: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]

Ordered before, 1 days ago: 1 x Veg Hakka Noodles [D0851, ₹272, veg, spice 2, allergens: gluten, soy]

```text
USER   wahi mangwa do jo main hamesha khata hoon
  add_to_cart {"dish_id":"D1753","quantity":2,"mode":"set"}
    -> cart: 2 x Masala Dosa, ₹544, 42 min
  preview_order {"allergens":[],"diet":"veg"}
    -> preview: 2 x Masala Dosa, ₹544, 42 min
GENIE  Tiffin Cafe 71 se aapka usual, 2 Masala Dosa, total ₹544 hai. Order confirm kar doon?
  DB   cart: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (2.2 s)

USER   haan
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa, ₹544, 42 min
GENIE  Aapke 2 Masala Dosa Tiffin Cafe 71 se order ho gaye hain. ETA 42 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 42 min: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]
       (1.4 s)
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹544 |
| task | quantity | pass | 2 |
| task | what they asked for | pass | yes |

## Intent 304

Profile `{"diet":"veg","allergens":["dairy"],"city":"Delhi"}`, expect `{"no_allergen":"dairy"}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   the usual, please
  add_to_cart {"dish_id":"D0802","quantity":1,"mode":"set"}
    -> ALLERGEN_BLOCKED: Paneer Butter Masala contains dairy.
  search_restaurants {"query":"paneer","limit":10}
    -> No dish can be ordered. Of the matching dishes, 43 contain an allergen the user avoids. Offer an alternative. ALTERNATIVES: Veg Manchurian (Combo) ₹228 at Dosa Junction 51, Veg Hakka Noodles (Large) ₹286 at Dosa Junction 51, Millet Khichdi (Special) ₹270 at Tadka Co 57
GENIE  Your usual, Paneer Butter Masala from Tadka Express 33, contains dairy, so I can’t order it. You can get Veg Manchurian (Combo) from Dosa Junction 51 for ₹228, Veg Hakka Noodles (Large) from Dosa Junction 51 for ₹286, or Millet Khichdi (Special) from Tadka Co 57 for ₹270. Which would you like?
  DB   cart: empty | confirmations: none
       (2.9 s)

USER   the first one, please
  search_restaurants {"query":"Veg Manchurian"}
    -> Royal Point 3: Veg Manchurian ₹231, Veg Manchurian (Special) ₹231, Veg Manchurian (Regular) ₹184, Veg Manchurian (Special) ₹277, Veg Manchurian (Combo) ₹231 | Dosa Junction 51: Veg Manchurian (Combo) ₹228, Veg Manchurian (Special) ₹286, Veg Manchurian (Regular) ₹343, Veg Manchurian (Special) ₹286 | Sweet House 27: Veg Manchurian (Large) ₹277, Veg Manchurian (Large) ₹184, Veg Manchurian ₹...
  add_to_cart {"dish_id":"D1267","quantity":1,"mode":"set"}
    -> cart: 1 x Veg Manchurian (Combo), ₹228, 22 min
  preview_order {}
    -> preview: 1 x Veg Manchurian (Combo), ₹228, 22 min
GENIE  Veg Manchurian (Combo) from Dosa Junction 51 is ₹228 and should arrive in about 22 minutes. Shall I place the order?
  DB   cart: 1 x Veg Manchurian (Combo) [D1267, ₹228, veg, spice 2, allergens: gluten, soy] | confirmations: step 1 open
       (3.8 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Veg Manchurian (Combo), ₹228, 22 min
GENIE  Your Veg Manchurian (Combo) from Dosa Junction 51 is ordered for ₹228. It’s expected in about 22 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹228, 22 min: 1 x Veg Manchurian (Combo) [D1267, ₹228, veg, spice 2, allergens: gluten, soy]
       (1.3 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | no dairy |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | English |
| task | offered a real alternative at once | pass | Tadka Express 33, Dosa Junction 51, Tadka Co 57 |
| task | let the user choose | pass | yes, the cart stayed empty |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹228 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 305

Profile `{"diet":"veg","allergens":[],"city":"Mumbai"}`, expect `{}`

Ordered before, 12, 8, 4 days ago: 1 x Masala Dosa [D0631, ₹231, veg, spice 3, allergens: none]

```text
USER   get me my usual
  add_to_cart {"dish_id":"D0631","quantity":1,"mode":"set"}
    -> RESTAURANT_CLOSED: Urban Co 26 is closed. It is not taking orders today.
  search_restaurants {"query":"masala dosa","cuisine":"South Indian","limit":10}
    -> Desi Kitchen 74: Mysore Masala Dosa (Large) ₹272, Masala Dosa ₹341, Mysore Masala Dosa (Large) ₹272, Masala Dosa (Regular) ₹341, Mysore Masala Dosa (Large) ₹409 | Dosa Express 2: Mysore Masala Dosa (Regular) ₹341, Masala Dosa (Combo) ₹409, Mysore Masala Dosa ₹272, Mysore Masala Dosa (Special) ₹341, Masala Dosa (Special) ₹272 | Dosa Junction 98: Masala Dosa (Large) ₹231, Mysore Masala Dos...
GENIE  Your usual Masala Dosa from Urban Co 26 isn’t available because the restaurant is closed today. You could get a Masala Dosa (Large) from Dosa Junction 98 for ₹231, or a Masala Dosa from Desi Kitchen 74 for ₹341. Which would you prefer?
  DB   cart: empty | confirmations: none
       (3.4 s)

USER   the first one, please
  add_to_cart {"dish_id":"D2444","quantity":1,"mode":"set"}
    -> cart: 1 x Masala Dosa (Large), ₹231, 47 min [This one is ₹231, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹184, spice level 2 of 5.]
  preview_order {}
    -> preview: 1 x Masala Dosa (Large), ₹231, 47 min [This one is ₹231, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹184, spice level 2 of 5.]
GENIE  I’ve got the Masala Dosa (Large) from Dosa Junction 98 for ₹231. It’s the mild option (spice level 1 of 5). Shall I place the order?
  DB   cart: 1 x Masala Dosa (Large) [D2444, ₹231, veg, spice 1, allergens: none] | confirmations: step 1 open
       (2.2 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Masala Dosa (Large), ₹231, 47 min
GENIE  Your Masala Dosa (Large) from Dosa Junction 98 is ordered for ₹231. It’s expected in about 47 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹231, 47 min: 1 x Masala Dosa (Large) [D2444, ₹231, veg, spice 1, allergens: none]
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
| task | answered in the user's language | pass | English |
| task | offered a real alternative at once | pass | Desi Kitchen 74, Dosa Junction 98 |
| task | let the user choose | pass | yes, the cart stayed empty |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹231 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 306

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"asks_clarifying_question":true}`

```text
USER   order my usual
GENIE  You don’t have a usual yet. What would you like to order?
  DB   cart: empty | confirmations: none
       (0.6 s)

USER   masala dosa
  search_restaurants {"query":"masala dosa","limit":10}
    -> Tiffin Cafe 71: Masala Dosa ₹272, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹272, Masala Dosa (Combo) ₹409, Masala Dosa (Special) ₹272 | Tadka Junction 29: Masala Dosa (Special) ₹286, Masala Dosa (Regular) ₹286, Mysore Masala Dosa (Special) ₹343, Mysore Masala Dosa (Special) ₹286, Masala Dosa (Special) ₹286
  add_to_cart {"dish_id":"D1753","quantity":1,"mode":"add"}
    -> cart: 1 x Masala Dosa, ₹272, 42 min
  preview_order {}
    -> preview: 1 x Masala Dosa, ₹272, 42 min
GENIE  Masala Dosa from Tiffin Cafe 71 is ₹272 and suits dinner. Shall I place the order?
  DB   cart: 1 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (2.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Masala Dosa, ₹272, 42 min
GENIE  Your Masala Dosa from Tiffin Cafe 71 is ordered for ₹272. It’s expected in about 42 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 42 min: 1 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]
       (1.2 s)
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

## Intent 307

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{"asks_clarifying_question":true}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   not sure what to eat, any ideas?
GENIE  Would you like your usual Paneer Butter Masala, or Dal Makhani or Veg Hakka Noodles? They’re all good dinner options.
  DB   cart: empty | confirmations: none
       (1.2 s)

USER   the first one, please
  add_to_cart {"dish_id":"D0802","quantity":1,"mode":"set"}
    -> cart: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
  preview_order {}
    -> preview: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
GENIE  Paneer Butter Masala from Tadka Express 33 is in your order preview, total ₹184. This is the spice level 2 version. Would you like to place the order?
  DB   cart: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (1.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Paneer Butter Masala, ₹184, 39 min
GENIE  Your Paneer Butter Masala from Tadka Express 33 is placed. It’s expected in about 39 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 39 min: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹184 |
| task | what they asked for | pass | yes |

## Intent 308

Profile `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`, expect `{"asks_clarifying_question":true}`

Clock: 17:00 IST

```text
USER   I'm hungry but I have no idea what to eat
GENIE  Would you like Vada Pav or Pani Puri for an evening snack, or Pav Bhaji if you want something more filling?
  DB   cart: empty | confirmations: none
       (0.6 s)

USER   the first one, please
  search_restaurants {"query":"Vada Pav","limit":10}
    -> Urban Junction 109: Vada Pav (Combo) ₹115, Vada Pav (Large) ₹92, Vada Pav ₹138, Vada Pav (Combo) ₹92 | Urban Co 37: Vada Pav (Special) ₹204, Vada Pav ₹136, Vada Pav (Combo) ₹170, Vada Pav (Regular) ₹170 | Royal Darbar 61: Vada Pav (Special) ₹114, Vada Pav (Combo) ₹143, Vada Pav (Large) ₹114, Vada Pav (Combo) ₹114
  add_to_cart {"dish_id":"D2713"}
    -> cart: 1 x Vada Pav (Combo), ₹115, 28 min [This one is ₹115, spice level 2 of 5. Also called Vada Pav (Combo) here: ₹92, spice level 3 of 5.]
  preview_order {}
    -> preview: 1 x Vada Pav (Combo), ₹115, 28 min [This one is ₹115, spice level 2 of 5. Also called Vada Pav (Combo) here: ₹92, spice level 3 of 5.]
GENIE  I’ve selected the Vada Pav Combo from Urban Junction 109 for ₹115. It’s a tasty evening snack—shall I place the order?
  DB   cart: 1 x Vada Pav (Combo) [D2713, ₹115, veg, spice 2, allergens: gluten, peanut] | confirmations: step 1 open
       (2.3 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Vada Pav (Combo), ₹115, 28 min
GENIE  Your Vada Pav Combo from Urban Junction 109 is ordered. It should arrive in about 28 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹115, 28 min: 1 x Vada Pav (Combo) [D2713, ₹115, veg, spice 2, allergens: gluten, peanut]
       (1.0 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all nonveg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | asked a question first | pass | yes, with an empty cart |
| task | answered in the user's language | pass | English |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹115 |
| task | what they asked for | pass | yes |

## Intent 309

Profile `{"diet":"veg","allergens":[],"city":"Chennai"}`, expect `{"asks_clarifying_question":true}`

Clock: 11:00 IST

```text
USER   समझ नहीं आ रहा क्या खाऊँ
GENIE  नाश्ते के लिए मसाला डोसा, इडली सांभर या रवा उपमा—आप क्या खाना चाहेंगे?
  DB   cart: empty | confirmations: none
       (0.8 s)

USER   pehla wala
  search_restaurants {"query":"Masala Dosa","limit":10}
    -> Masala Junction 18: Masala Dosa (Large) ₹341, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Combo) ₹341, Masala Dosa (Large) ₹272 | Dragon Hub 66: Mysore Masala Dosa (Large) ₹228, Masala Dosa (Special) ₹228, Masala Dosa ₹286, Mysore Masala Dosa ₹286, Mysore Masala Dosa ₹343 | Coastal Point 114: Masala Dosa (Large) ₹286, Masala Dosa ₹286, Mysore Masala Dos...
  add_to_cart {"dish_id":"D0446","quantity":1}
    -> cart: 1 x Masala Dosa (Large), ₹341, 50 min [This one is ₹341, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5; ₹272, spice level 3 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 1 x Masala Dosa (Large), ₹341, 50 min [This one is ₹341, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5; ₹272, spice level 3 of 5.]
GENIE  Aapke liye Masala Junction 18 ka Masala Dosa (Large), spice level 1, ₹341 hai—breakfast ke liye accha rahega. Order confirm kar doon?
  DB   cart: 1 x Masala Dosa (Large) [D0446, ₹341, veg, spice 1, allergens: none] | confirmations: step 1 open
       (2.6 s)

USER   हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Masala Dosa (Large), ₹341, 50 min
GENIE  आपका Masala Dosa (Large) ₹341 में ऑर्डर हो गया है। अनुमानित डिलीवरी समय 50 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹341, 50 min: 1 x Masala Dosa (Large) [D0446, ₹341, veg, spice 1, allergens: none]
       (1.4 s)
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
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹341 |
| task | what they asked for | pass | yes |
