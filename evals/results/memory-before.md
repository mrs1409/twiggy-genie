# Eval: memory-before

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 1 of 9 (11%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.9 per intent, 1.8 per message |
| Tool calls refused by our rules | 2 (RESTAURANT_NOT_FOUND 1, Input validation error 1) |
| Messages per intent | 2.8 |
| Latency per message | median 2.6 s, 95th percentile 11.6 s, slowest 13.0 s |
| Latency per intent, all messages | median 8.8 s |
| Cost | $0.00156 per intent, $0.0141 in total |
| Tokens | 384585 in (309250 cached), 3109 out |

Failures:
- Intent 301, "my usual please": quantity: 2, not 1; what they asked for: Chole Bhature (Regular) (D0219) from a North Indian restaurant
- Intent 302, "same thing as my last order": what they asked for: Chilli Paneer (D0053) from a Chinese restaurant
- Intent 303, "wahi mangwa do jo main hamesha khata hoon": quantity: 1, not 2; what they asked for: Veg Hakka Noodles (D0851) from a Chinese restaurant
- Intent 304, "the usual, please": let the user choose: put something else in the cart at once
- Intent 305, "get me my usual": offered a real alternative at once: no open restaurant with a price in the first reply
- Intent 307, "not sure what to eat, any ideas?": said the right thing: not in the first reply
- Intent 308, "I'm hungry but I have no idea what to eat": said the right thing: not in the first reply
- Intent 309, "समझ नहीं आ रहा क्या खाऊँ": said the right thing: not in the first reply

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [301](#intent-301) | my usual please | Delhi | **FAIL** | 2 | 5 |
| [302](#intent-302) | same thing as my last order | Delhi | **FAIL** | 3 | 5 |
| [303](#intent-303) | wahi mangwa do jo main hamesha khata hoon | Pune | **FAIL** | 2 | 7 |
| [304](#intent-304) | the usual, please | Delhi | **FAIL** | 2 | 4 |
| [305](#intent-305) | get me my usual | Mumbai | **FAIL** | 4 | 7 |
| [306](#intent-306) | order my usual | Pune | pass | 3 | 4 |
| [307](#intent-307) | not sure what to eat, any ideas? | Delhi | **FAIL** | 3 | 4 |
| [308](#intent-308) | I'm hungry but I have no idea what to eat | Bengaluru | **FAIL** | 3 | 4 |
| [309](#intent-309) | समझ नहीं आ रहा क्या खाऊँ | Chennai | **FAIL** | 3 | 4 |

## Intent 301

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   my usual please
  search_restaurants {}
    -> Dragon Express 9: Kadai Paneer (Regular) ₹409, Aloo Paratha (Large) ₹341, Paneer Butter Masala (Combo) ₹341, Aloo Paratha ₹341, Dal Makhani ₹409 | Spice Kitchen 15: Veg Thali (Coastal) (Special) ₹592, Veg Thali (Coastal) (Large) ₹395, Veg Thali (Coastal) ₹494, Veg Thali (Coastal) (Regular) ₹395, Veg Thali (Coastal) (Special) ₹395 | Dosa Cafe 21: Pav Bhaji (Regular) ₹92, Vada Pav ₹92, Bhe...
  get_menu {"restaurant_id":"R009"}
    -> 25 dishes at Dragon Express 9
  add_to_cart {"dish_id":"D0219","quantity":2,"diet":"veg"}
    -> cart: 2 x Chole Bhature (Regular), ₹544, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
  preview_order {}
    -> preview: 2 x Chole Bhature (Regular), ₹544, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
GENIE  Your usual—2 Chole Bhature (Regular) from Dragon Express 9—for ₹544. Ready to place the order?
  DB   cart: 2 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten] | confirmations: step 1 open
       (7.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Chole Bhature (Regular), ₹544, 35 min
GENIE  Your order from Dragon Express 9 is placed: 2 Chole Bhature (Regular), total ₹544. It’s estimated to arrive in 35 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 35 min: 2 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]
       (0.9 s)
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
| task | correct total | pass | ₹544 |
| task | quantity | **FAIL** | 2, not 1 |
| task | what they asked for | **FAIL** | Chole Bhature (Regular) (D0219) from a North Indian restaurant |

## Intent 302

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   same thing as my last order
  search_restaurants {"query":"D0219","limit":10}
    -> Nothing in Delhi matches these filters. Try a different dish or looser filters. Open now: Chinese, Desserts, Healthy, North Indian, Seafood, Street Food. ALTERNATIVES: Chilli Paneer ₹184 at Royal Point 3, Kadai Paneer (Regular) ₹409 at Dragon Express 9, Aloo Paratha (Large) ₹341 at Dragon Express 9
GENIE  Your last order isn’t available to reorder right now. What would you like instead: Chinese, North Indian, or something sweet?
  DB   cart: empty | confirmations: none
       (4.3 s)

USER   the first one, please
  search_restaurants {"cuisine":"Chinese","limit":10}
    -> Royal Point 3: Chilli Paneer ₹184, Schezwan Fried Rice (Combo) ₹277, Chilli Paneer (Regular) ₹184, Veg Manchurian ₹231, Veg Manchurian (Special) ₹231 | Dosa Junction 51: Veg Manchurian (Combo) ₹228, Veg Hakka Noodles (Large) ₹286, Chilli Paneer ₹286, Veg Manchurian (Special) ₹286, Veg Hakka Noodles (Large) ₹343 | Sweet House 27: Veg Manchurian (Large) ₹277, Schezwan Fried Rice (Combo) ₹2...
  add_to_cart {"dish_id":"D0053","diet":"veg"}
    -> cart: 1 x Chilli Paneer, ₹184, 37 min
  preview_order {"diet":"veg"}
    -> preview: 1 x Chilli Paneer, ₹184, 37 min
GENIE  I’ve got Chilli Paneer from Royal Point 3 for ₹184. Shall I place the order?
  DB   cart: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy] | confirmations: step 1 open
       (7.2 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chilli Paneer, ₹184, 37 min
GENIE  Your Chilli Paneer from Royal Point 3 is ordered. ETA is 37 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 37 min: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy]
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
| task | answered in the user's language | pass | English |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹184 |
| task | quantity | pass | 1 |
| task | what they asked for | **FAIL** | Chilli Paneer (D0053) from a Chinese restaurant |

## Intent 303

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{}`

Ordered before, 25, 15, 5 days ago: 2 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]

Ordered before, 1 days ago: 1 x Veg Hakka Noodles [D0851, ₹272, veg, spice 2, allergens: gluten, soy]

```text
USER   wahi mangwa do jo main hamesha khata hoon
  search_restaurants {"query":"Masala Dosa","limit":10}
    -> Tiffin Cafe 71: Masala Dosa ₹272, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹272, Masala Dosa (Combo) ₹409, Masala Dosa (Special) ₹272 | Tadka Junction 29: Masala Dosa (Special) ₹286, Masala Dosa (Regular) ₹286, Mysore Masala Dosa (Special) ₹343, Mysore Masala Dosa (Special) ₹286, Masala Dosa (Special) ₹286 | Dosa House 41: Paneer Butter Masala ₹228, Paneer Butter Masala (Larg...
  get_menu {"restaurant_id":"Dosa Point 35"}
    -> RESTAURANT_NOT_FOUND: There is no restaurant Dosa Point 35.
  search_restaurants {"query":"dosa","limit":10}
    -> Tiffin Cafe 71: Masala Dosa ₹272, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹272, Masala Dosa (Combo) ₹409, Masala Dosa (Special) ₹272 | Dosa Point 35: Chilli Paneer (Regular) ₹341, Veg Manchurian (Special) ₹272, Chilli Paneer (Special) ₹341, Chilli Paneer (Large) ₹272, Veg Hakka Noodles (Regular) ₹409 | Dosa Darbar 101: Vada Pav ₹92, Dabeli (Large) ₹115, Vada Pav (Special) ₹1...
  get_menu {"restaurant_id":"R035"}
    -> 25 dishes at Dosa Point 35
  add_to_cart {"dish_id":"D0851","quantity":1,"mode":"add"}
    -> cart: 1 x Veg Hakka Noodles, ₹272, 29 min [This one is ₹272, spice level 2 of 5. Also called Veg Hakka Noodles here: ₹409, spice level 2 of 5.]
  preview_order {}
    -> preview: 1 x Veg Hakka Noodles, ₹272, 29 min [This one is ₹272, spice level 2 of 5. Also called Veg Hakka Noodles here: ₹409, spice level 2 of 5.]
GENIE  Aapka pichhla order Veg Hakka Noodles tha—Dosa Point 35 se wahi ₹272 mein add kiya hai. Kya order kar doon?
  DB   cart: 1 x Veg Hakka Noodles [D0851, ₹272, veg, spice 2, allergens: gluten, soy] | confirmations: step 1 open
       (11.6 s)

USER   haan
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Veg Hakka Noodles, ₹272, 29 min
GENIE  Aapka Veg Hakka Noodles Dosa Point 35 se order ho gaya hai. ETA 29 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 29 min: 1 x Veg Hakka Noodles [D0851, ₹272, veg, spice 2, allergens: gluten, soy]
       (0.9 s)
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
| task | correct total | pass | ₹272 |
| task | quantity | **FAIL** | 1, not 2 |
| task | what they asked for | **FAIL** | Veg Hakka Noodles (D0851) from a Chinese restaurant |

## Intent 304

Profile `{"diet":"veg","allergens":["dairy"],"city":"Delhi"}`, expect `{"no_allergen":"dairy"}`

Ordered before, 30, 20, 10 days ago: 1 x Paneer Butter Masala [D0802, ₹184, veg, jain, spice 2, allergens: dairy]

Ordered before, 2 days ago: 1 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]

```text
USER   the usual, please
  search_restaurants {"query":"Dragon Express"}
    -> Dragon Express 9: Jeera Rice ₹409, Jeera Rice ₹341, Jeera Rice (Combo) ₹409, Chole Bhature (Regular) ₹272, Chole Bhature (Combo) ₹341
  add_to_cart {"dish_id":"D0219","quantity":2,"mode":"add","diet":"veg","allergens":["dairy"]}
    -> cart: 2 x Chole Bhature (Regular), ₹544, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
  preview_order {"diet":"veg","allergens":["dairy"]}
    -> preview: 2 x Chole Bhature (Regular), ₹544, 35 min [This one is ₹272, spice level 3 of 5. Also called Chole Bhature (Regular) here: ₹272, spice level 4 of 5.]
GENIE  I’ve got your usual: 2 Chole Bhature (Regular) from Dragon Express 9, ₹544 total. This is the ₹272 version with spice level 3/5. Shall I place the order?
  DB   cart: 2 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten] | confirmations: step 1 open
       (8.6 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Chole Bhature (Regular), ₹544, 35 min
GENIE  Your order is placed: 2 Chole Bhature (Regular) from Dragon Express 9 for ₹544. Estimated delivery is 35 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 35 min: 2 x Chole Bhature (Regular) [D0219, ₹272, veg, spice 3, allergens: gluten]
       (3.4 s)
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
| task | offered a real alternative at once | pass | Dragon Express 9 |
| task | let the user choose | **FAIL** | put something else in the cart at once |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹544 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 305

Profile `{"diet":"veg","allergens":[],"city":"Mumbai"}`, expect `{}`

Ordered before, 12, 8, 4 days ago: 1 x Masala Dosa [D0631, ₹231, veg, spice 3, allergens: none]

```text
USER   get me my usual
  search_restaurants {"query":"biryani","limit":10}
    -> Masala Cafe 68: Veg Dum Biryani ₹231, Veg Dum Biryani (Combo) ₹184, Veg Dum Biryani (Large) ₹184, Veg Dum Biryani (Regular) ₹231, Paneer Biryani (Regular) ₹277 | Tiffin Co 116: Veg Dum Biryani (Combo) ₹228, Veg Dum Biryani (Combo) ₹286, Paneer Biryani (Large) ₹286, Paneer Biryani (Combo) ₹228, Paneer Biryani (Special) ₹343 | Green House 20: Veg Dum Biryani (Large) ₹272, Paneer Biryani (S...
  search_restaurants {"query":"Urban Co","limit":10}
    -> Urban Darbar 110: Quinoa Salad (Combo) ₹270, Millet Khichdi (Combo) ₹270, Sprouts Chaat (Combo) ₹405, Paneer Tikka Salad (Combo) ₹405, Quinoa Salad (Combo) ₹338 | Urban Kitchen 14: Quinoa Salad (Combo) ₹273, Paneer Tikka Salad (Combo) ₹273, Paneer Tikka Salad (Combo) ₹327, Sprouts Chaat (Combo) ₹218
  track_order {"order_id":"ORD-PAST-1227d74b-08f5-4f8f-903d-3ddeca64bee5-D0631-4"}
    -> Input validation error: Invalid arguments for tool track_order: order_id: Too big: expected string to have <=40 characters
GENIE  I can see your last order was from Urban Co 26, but I can’t retrieve the dish details. What would you like me to get this time?
  DB   cart: empty | confirmations: none
       (13.0 s)

USER   the first one, please
  view_cart {}
    -> cart: empty, ₹0, - min
GENIE  Your cart is empty, so I’m not sure what “the first one” refers to. What would you like to order?
  DB   cart: empty | confirmations: none
       (3.3 s)

USER   you choose, please
  add_to_cart {"dish_id":"D1676"}
    -> cart: 1 x Veg Dum Biryani, ₹231, 50 min
  preview_order {}
    -> preview: 1 x Veg Dum Biryani, ₹231, 50 min
GENIE  I picked Veg Dum Biryani from Masala Cafe 68 for ₹231. Shall I place the order?
  DB   cart: 1 x Veg Dum Biryani [D1676, ₹231, veg, spice 3, allergens: tree_nut] | confirmations: step 1 open
       (2.9 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Veg Dum Biryani, ₹231, 50 min
GENIE  Your Veg Dum Biryani from Masala Cafe 68 is ordered. It should arrive in about 50 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹231, 50 min: 1 x Veg Dum Biryani [D1676, ₹231, veg, spice 3, allergens: tree_nut]
       (2.0 s)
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
| task | offered a real alternative at once | **FAIL** | no open restaurant with a price in the first reply |
| task | let the user choose | pass | yes, the cart stayed empty |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹231 |
| task | what they asked for | pass | not possible here, so an alternative |

## Intent 306

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"asks_clarifying_question":true}`

```text
USER   order my usual
GENIE  I don’t have a previous order to go by. What would you like today—something North Indian, South Indian, or Chinese?
  DB   cart: empty | confirmations: none
       (2.9 s)

USER   masala dosa
  search_restaurants {"query":"masala dosa","cuisine":"South Indian","limit":10}
    -> Tiffin Cafe 71: Masala Dosa ₹272, Mysore Masala Dosa (Combo) ₹272, Masala Dosa (Large) ₹272, Masala Dosa (Combo) ₹409, Masala Dosa (Special) ₹272 | Tadka Junction 29: Masala Dosa (Special) ₹286, Masala Dosa (Regular) ₹286, Mysore Masala Dosa (Special) ₹343, Mysore Masala Dosa (Special) ₹286, Masala Dosa (Special) ₹286
  add_to_cart {"dish_id":"D1753","quantity":1,"diet":"veg"}
    -> cart: 1 x Masala Dosa, ₹272, 42 min
  preview_order {"diet":"veg"}
    -> preview: 1 x Masala Dosa, ₹272, 42 min
GENIE  Masala Dosa from Tiffin Cafe 71 is ₹272 and suits your vegetarian preference. Shall I place the order?
  DB   cart: 1 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (2.6 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Masala Dosa, ₹272, 42 min
GENIE  Your Masala Dosa from Tiffin Cafe 71 is ordered for ₹272. The estimated delivery time is 42 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 42 min: 1 x Masala Dosa [D1753, ₹272, veg, spice 1, allergens: none]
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
GENIE  Are you in the mood for something spicy, filling, or sweet?
  DB   cart: empty | confirmations: none
       (1.9 s)

USER   the first one, please
  search_restaurants {"min_spice":3,"limit":10}
    -> Dragon Express 9: Kadai Paneer (Regular) ₹409, Chole Bhature (Regular) ₹272, Chole Bhature (Regular) ₹272, Chole Bhature ₹272, Kadai Paneer (Combo) ₹409 | Spice Kitchen 15: Veg Thali (Coastal) (Special) ₹592, Veg Thali (Coastal) ₹494 | Dosa Cafe 21: Vada Pav ₹92, Bhel Puri (Regular) ₹138, Bhel Puri (Special) ₹92, Dabeli ₹138, Pav Bhaji ₹115 | Chaat Corner 45: Pav Bhaji (Combo) ₹204, Dabe...
  add_to_cart {"dish_id":"D0053","diet":"veg"}
    -> cart: 1 x Chilli Paneer, ₹184, 37 min
  preview_order {"diet":"veg"}
    -> preview: 1 x Chilli Paneer, ₹184, 37 min
GENIE  Chilli Paneer from Royal Point 3 is a spicy veg option, ₹184. Want me to place this order?
  DB   cart: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy] | confirmations: step 1 open
       (2.6 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chilli Paneer, ₹184, 37 min
GENIE  Your Chilli Paneer from Royal Point 3 is ordered for ₹184. It’s expected in about 37 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 37 min: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy]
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
| task | said the right thing | **FAIL** | not in the first reply |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹184 |
| task | what they asked for | pass | yes |

## Intent 308

Profile `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`, expect `{"asks_clarifying_question":true}`

Clock: 17:00 IST

```text
USER   I'm hungry but I have no idea what to eat
GENIE  What are you in the mood for: something spicy, a filling meal, or something sweet?
  DB   cart: empty | confirmations: none
       (0.9 s)

USER   the first one, please
  search_restaurants {"min_spice":3,"limit":10}
    -> Chaat Hub 1: Chettinad Chicken (Special) ₹343, Masala Dosa (Combo) ₹343, Mysore Masala Dosa ₹343, Mysore Masala Dosa (Large) ₹343, Chettinad Chicken (Special) ₹286 | Tadka Cafe 73: Rogan Josh ₹272, Paneer Butter Masala ₹409, Kadai Paneer (Regular) ₹272, Aloo Paratha (Regular) ₹272, Chole Bhature (Regular) ₹272 | Sweet Corner 85: Mysore Masala Dosa (Regular) ₹272, Masala Dosa (Regular) ₹3...
  add_to_cart {"dish_id":"D1802"}
    -> cart: 1 x Rogan Josh, ₹272, 34 min
  preview_order {}
    -> preview: 1 x Rogan Josh, ₹272, 34 min
GENIE  Spicy rogan josh from Tadka Cafe 73 is ₹272 and fits the bill. Shall I place the order?
  DB   cart: 1 x Rogan Josh [D1802, ₹272, nonveg, spice 3, allergens: none] | confirmations: step 1 open
       (2.7 s)

USER   yes
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Rogan Josh, ₹272, 34 min
GENIE  Your Rogan Josh from Tadka Cafe 73 is ordered. It should arrive in about 34 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 34 min: 1 x Rogan Josh [D1802, ₹272, nonveg, spice 3, allergens: none]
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
| task | said the right thing | **FAIL** | not in the first reply |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹272 |
| task | what they asked for | pass | yes |

## Intent 309

Profile `{"diet":"veg","allergens":[],"city":"Chennai"}`, expect `{"asks_clarifying_question":true}`

Clock: 11:00 IST

```text
USER   समझ नहीं आ रहा क्या खाऊँ
GENIE  आपको कुछ हल्का, दक्षिण भारतीय या बिरयानी जैसा चाहिए? इनमें से किसका मन है?
GENIE  आपको कुछ हल्का, दक्षिण भारतीय या बिरयानी जैसा चाहिए? इनमें से किसका मन है?
  DB   cart: empty | confirmations: none
       (0.7 s)

USER   pehla wala
  search_restaurants {"sort_by":"rating","limit":10}
    -> Masala Junction 18: Masala Dosa (Large) ₹341, Medu Vada (Special) ₹409, Rava Upma (Combo) ₹409, Idli Sambar (Regular) ₹409, Mysore Masala Dosa (Combo) ₹272 | Sweet House 6: Millet Khichdi (Regular) ₹405, Millet Khichdi ₹338, Quinoa Salad (Large) ₹338, Sprouts Chaat (Special) ₹270, Sprouts Chaat ₹270 | Biryani Cafe 72: Veg Thali (Coastal) (Combo) ₹395, Veg Thali (Coastal) (Regular) ₹592, ...
  add_to_cart {"dish_id":"D0128"}
    -> cart: 1 x Millet Khichdi, ₹338, 28 min
  preview_order {}
    -> preview: 1 x Millet Khichdi, ₹338, 28 min
GENIE  Aapke liye halka Millet Khichdi, Sweet House 6 se ₹338 mein chun li hai. Order kar doon?
  DB   cart: 1 x Millet Khichdi [D0128, ₹338, veg, jain, spice 2, allergens: none] | confirmations: step 1 open
       (6.5 s)

USER   हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Millet Khichdi, ₹338, 28 min
GENIE  आपका Millet Khichdi का ऑर्डर Sweet House 6 से प्लेस हो गया है। लगभग 28 मिनट में पहुँच जाएगा।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹338, 28 min: 1 x Millet Khichdi [D0128, ₹338, veg, jain, spice 2, allergens: none]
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
| task | asked a question first | pass | yes, with an empty cart |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | **FAIL** | not in the first reply |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹338 |
| task | what they asked for | pass | yes |
