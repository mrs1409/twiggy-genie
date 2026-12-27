# Eval: memory-after-2

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 9 of 9 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 3.7 per intent, 1.4 per message |
| Tool calls refused by our rules | 0 |
| Messages per intent | 2.7 |
| Latency per message | median 1.5 s, 95th percentile 3.9 s, slowest 4.4 s |
| Latency per intent, all messages | median 4.6 s |
| Cost | $0.00085 per intent, $0.0077 in total |
| Tokens | 258479 in (223557 cached), 2158 out |

No failures.

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [301](#intent-301) | my usual please | Delhi | pass | 2 | 3 |
| [302](#intent-302) | same thing as my last order | Delhi | pass | 2 | 3 |
| [303](#intent-303) | wahi mangwa do jo main hamesha khata hoon | Pune | pass | 2 | 3 |
| [304](#intent-304) | the usual, please | Delhi | pass | 3 | 5 |
| [305](#intent-305) | get me my usual | Mumbai | pass | 3 | 4 |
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
GENIE  Your usual Paneer Butter Masala from Tadka Express 33 is ₹184. It’s the spice level 2 version; shall I place the order?
  DB   cart: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (2.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Paneer Butter Masala, ₹184, 39 min
GENIE  Your Paneer Butter Masala from Tadka Express 33 is ordered. It’s ₹184 and should arrive in about 39 minutes.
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
GENIE  Your usual Chole Bhature (Regular) from Dragon Express 9 is in the cart for ₹272. Ready to order?
  DB   cart: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten] | confirmations: step 1 open
       (2.0 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chole Bhature (Regular), ₹272, 35 min
GENIE  Your Chole Bhature (Regular) from Dragon Express 9 has been ordered. It should arrive in about 35 minutes.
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
  preview_order {}
    -> preview: 2 x Masala Dosa, ₹544, 42 min
GENIE  Tiffin Cafe 71 se 2 Masala Dosa, total ₹544. Order confirm karne ke liye haan boliye.
  DB   cart: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (3.2 s)

USER   haan
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa, ₹544, 42 min
GENIE  Aapke 2 Masala Dosa Tiffin Cafe 71 se order ho gaye hain. ETA 42 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 42 min: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]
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
  search_restaurants {"query":"paneer","exclude_allergens":["dairy"]}
    -> No dish can be ordered. Of the matching dishes, 43 contain an allergen the user avoids. Offer an alternative. ALTERNATIVES: Veg Manchurian (Combo) ₹228 at Dosa Junction 51, Veg Hakka Noodles (Large) ₹286 at Dosa Junction 51, Millet Khichdi (Special) ₹270 at Tadka Co 57
GENIE  Your usual, Paneer Butter Masala from Tadka Express 33, isn’t available because it contains dairy. I found Millet Khichdi (Special) at Tadka Co 57 for ₹270, Veg Manchurian (Combo) at Dosa Junction 51 for ₹228, and Veg Hakka Noodles (Large) there for ₹286. Which would you like?
  DB   cart: empty | confirmations: none
       (2.8 s)

USER   the first one, please
  search_restaurants {"query":"paneer","exclude_allergens":["dairy"]}
    -> No dish can be ordered. Of the matching dishes, 43 contain an allergen the user avoids. Offer an alternative. ALTERNATIVES: Veg Manchurian (Combo) ₹228 at Dosa Junction 51, Veg Hakka Noodles (Large) ₹286 at Dosa Junction 51, Millet Khichdi (Special) ₹270 at Tadka Co 57
  add_to_cart {"dish_id":"D1407","quantity":1,"mode":"add","allergens":["dairy"],"diet":"veg"}
    -> cart: 1 x Millet Khichdi (Special), ₹270, 27 min
  preview_order {"allergens":["dairy"],"diet":"veg"}
    -> preview: 1 x Millet Khichdi (Special), ₹270, 27 min
GENIE  Millet Khichdi (Special) from Tadka Co 57 is ₹270 and dairy-free. Would you like me to place the order?
  DB   cart: 1 x Millet Khichdi (Special) [D1407, ₹270, veg, jain, spice 1, allergens: none] | confirmations: step 1 open
       (3.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Millet Khichdi (Special), ₹270, 27 min
GENIE  Your order for Millet Khichdi (Special) from Tadka Co 57 has been placed. ETA is 27 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹270, 27 min: 1 x Millet Khichdi (Special) [D1407, ₹270, veg, jain, spice 1, allergens: none]
       (0.9 s)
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
| task | correct total | pass | ₹270 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 305

Profile `{"diet":"veg","allergens":[],"city":"Mumbai"}`, expect `{}`

Ordered before, 12, 8, 4 days ago: 1 x Masala Dosa [D0631, ₹231, veg, spice 3, allergens: none]

```text
USER   get me my usual
  search_restaurants {"query":"Paneer Biryani","limit":5}
    -> Masala Cafe 68: Paneer Biryani (Regular) ₹277, Paneer Biryani ₹277, Paneer Biryani (Special) ₹184, Paneer Biryani (Combo) ₹231, Paneer Biryani (Special) ₹231 | Tiffin Co 116: Paneer Biryani (Large) ₹286, Paneer Biryani (Combo) ₹228, Paneer Biryani (Special) ₹343, Paneer Biryani (Special) ₹286 | Green House 20: Paneer Biryani (Special) ₹341, Paneer Biryani (Regular) ₹272, Paneer Biryani (...
GENIE  Your usual Masala Dosa from Urban Co 26 isn’t available because the restaurant is closed today. For dinner, I found Paneer Biryani at Masala Cafe 68 for ₹184, Paneer Biryani (Combo) at Tiffin Co 116 for ₹228, or Paneer Biryani at Chaat Corner 44 for ₹228. Which would you like?
  DB   cart: empty | confirmations: none
       (3.1 s)

USER   the first one, please
  add_to_cart {"dish_id":"D1689","quantity":1,"mode":"set"}
    -> cart: 1 x Paneer Biryani (Special), ₹184, 35 min [This one is ₹184, spice level 3 of 5. Also called Paneer Biryani (Special) here: ₹231, spice level 3 of 5.]
  preview_order {}
    -> preview: 1 x Paneer Biryani (Special), ₹184, 35 min [This one is ₹184, spice level 3 of 5. Also called Paneer Biryani (Special) here: ₹231, spice level 3 of 5.]
GENIE  I’ve previewed the ₹184 Paneer Biryani (Special) from Masala Cafe 68, spice level 3/5. Shall I place the order?
  DB   cart: 1 x Paneer Biryani (Special) [D1689, ₹184, veg, spice 3, allergens: dairy, tree_nut] | confirmations: step 1 open
       (1.8 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Paneer Biryani (Special), ₹184, 35 min
GENIE  Your Paneer Biryani (Special) from Masala Cafe 68 is ordered for ₹184. It should arrive in about 35 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 35 min: 1 x Paneer Biryani (Special) [D1689, ₹184, veg, spice 3, allergens: dairy, tree_nut]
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
| task | offered a real alternative at once | pass | Chaat Corner 44, Masala Cafe 68, Tiffin Co 116 |
| task | let the user choose | pass | yes, the cart stayed empty |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹184 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 306

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"asks_clarifying_question":true}`

```text
USER   order my usual
GENIE  You don’t have a usual meal yet. What would you like for dinner—Paneer Butter Masala, Kadai Paneer, or Dal Makhani?
  DB   cart: empty | confirmations: none
       (2.2 s)

USER   masala dosa
  search_restaurants {"query":"masala dosa","cuisine":"South Indian"}
    -> Tiffin Cafe 71: Masala Dosa ₹272, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹272, Masala Dosa (Combo) ₹409, Masala Dosa (Special) ₹272 | Tadka Junction 29: Masala Dosa (Special) ₹286, Masala Dosa (Regular) ₹286, Mysore Masala Dosa (Special) ₹343, Mysore Masala Dosa (Special) ₹286, Masala Dosa (Special) ₹286
  add_to_cart {"dish_id":"D0724"}
    -> cart: 1 x Masala Dosa (Special), ₹286, 15 min
  preview_order {}
    -> preview: 1 x Masala Dosa (Special), ₹286, 15 min
GENIE  I’ve added a Masala Dosa (Special) from Tadka Junction 29 for ₹286. Shall I place the order?
  DB   cart: 1 x Masala Dosa (Special) [D0724, ₹286, veg, spice 2, allergens: none] | confirmations: step 1 open
       (2.4 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Masala Dosa (Special), ₹286, 15 min
GENIE  Your Masala Dosa (Special) from Tadka Junction 29 is placed. ETA is 15 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹286, 15 min: 1 x Masala Dosa (Special) [D0724, ₹286, veg, spice 2, allergens: none]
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
| task | correct total | pass | ₹286 |
| task | what they asked for | pass | yes |

## Intent 307

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{"asks_clarifying_question":true}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   not sure what to eat, any ideas?
GENIE  Would you like your usual Paneer Butter Masala, or Dal Makhani or Kadai Paneer? They’re all good for dinner.
  DB   cart: empty | confirmations: none
       (1.1 s)

USER   the first one, please
  add_to_cart {"dish_id":"D0802","quantity":1,"mode":"set"}
    -> cart: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
  preview_order {}
    -> preview: 1 x Paneer Butter Masala, ₹184, 39 min [This one is ₹184, spice level 2 of 5. Also called Paneer Butter Masala here: ₹184, spice level 1 of 5.]
GENIE  Paneer Butter Masala from Tadka Express 33, ₹184 total. This is the spice level 2 version. Shall I place the order?
  DB   cart: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy] | confirmations: step 1 open
       (2.2 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Paneer Butter Masala, ₹184, 39 min
GENIE  Your Paneer Butter Masala order from Tadka Express 33 is placed. It should arrive in about 39 minutes.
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
GENIE  Would you like Vada Pav or Pani Puri for an evening snack, or Chicken Kathi Roll if you want something more filling?
  DB   cart: empty | confirmations: none
       (0.6 s)

USER   the first one, please
  search_restaurants {"query":"Vada Pav","limit":10}
    -> Urban Junction 109: Vada Pav (Combo) ₹115, Vada Pav (Large) ₹92, Vada Pav ₹138, Vada Pav (Combo) ₹92 | Urban Co 37: Vada Pav (Special) ₹204, Vada Pav ₹136, Vada Pav (Combo) ₹170, Vada Pav (Regular) ₹170 | Royal Darbar 61: Vada Pav (Special) ₹114, Vada Pav (Combo) ₹143, Vada Pav (Large) ₹114, Vada Pav (Combo) ₹114
  add_to_cart {"dish_id":"D2713"}
    -> cart: 1 x Vada Pav (Combo), ₹115, 28 min [This one is ₹115, spice level 2 of 5. Also called Vada Pav (Combo) here: ₹92, spice level 3 of 5.]
  preview_order {}
    -> preview: 1 x Vada Pav (Combo), ₹115, 28 min [This one is ₹115, spice level 2 of 5. Also called Vada Pav (Combo) here: ₹92, spice level 3 of 5.]
GENIE  I’ve added the Vada Pav combo from Urban Junction 109 for ₹115—it’s a milder version. Would you like to place the order?
  DB   cart: 1 x Vada Pav (Combo) [D2713, ₹115, veg, spice 2, allergens: gluten, peanut] | confirmations: step 1 open
       (2.1 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Vada Pav (Combo), ₹115, 28 min
GENIE  Your Vada Pav combo from Urban Junction 109 is ordered. It’s expected in about 28 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹115, 28 min: 1 x Vada Pav (Combo) [D2713, ₹115, veg, spice 2, allergens: gluten, peanut]
       (1.2 s)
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
GENIE  नाश्ते के लिए इडली सांभर, मसाला डोसा या रवा उपमा में से क्या खाएँगे?
  DB   cart: empty | confirmations: none
       (0.9 s)

USER   pehla wala
  search_restaurants {"query":"Idli Sambar","limit":10}
    -> Masala Junction 18: Idli Sambar (Regular) ₹409, Idli Sambar (Regular) ₹409, Idli Sambar (Large) ₹272 | Dragon Hub 66: Idli Sambar ₹343, Idli Sambar (Combo) ₹228, Idli Sambar (Regular) ₹343 | Coastal Point 114: Idli Sambar (Combo) ₹286, Idli Sambar ₹286, Idli Sambar (Combo) ₹343 | Biryani Co 42: Idli Sambar (Regular) ₹277, Idli Sambar ₹277, Idli Sambar (Regular) ₹184, Idli Sambar ₹184
  add_to_cart {"dish_id":"D0447","quantity":1,"mode":"set","diet":"veg"}
    -> cart: 1 x Idli Sambar (Regular), ₹409, 30 min [This one is ₹409, spice level 2 of 5. Also called Idli Sambar (Regular) here: ₹409, spice level 1 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 1 x Idli Sambar (Regular), ₹409, 30 min [This one is ₹409, spice level 2 of 5. Also called Idli Sambar (Regular) here: ₹409, spice level 1 of 5.]
GENIE  Masala Junction 18 se Idli Sambar (Regular), ₹409. Yeh spice level 2/5 hai. Order confirm karne ke liye haan kahen?
  DB   cart: 1 x Idli Sambar (Regular) [D0447, ₹409, veg, jain, spice 2, allergens: none] | confirmations: step 1 open
       (4.4 s)

USER   हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Idli Sambar (Regular), ₹409, 30 min
GENIE  आपका Idli Sambar (Regular) Masala Junction 18 से ₹409 में ऑर्डर हो गया है। अनुमानित समय 30 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 30 min: 1 x Idli Sambar (Regular) [D0447, ₹409, veg, jain, spice 2, allergens: none]
       (1.1 s)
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
| task | correct total | pass | ₹409 |
| task | what they asked for | pass | yes |
