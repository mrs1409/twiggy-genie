# Eval: hinglish-after-1

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 8 of 8 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.3 per intent, 1.9 per message |
| Tool calls refused by our rules | 1 (Input validation error 1) |
| Messages per intent | 2.3 |
| Latency per message | median 1.7 s, 95th percentile 12.3 s, slowest 12.3 s |
| Latency per intent, all messages | median 5.4 s |
| Cost | $0.00144 per intent, $0.0115 in total |
| Tokens | 280260 in (212538 cached), 1835 out |

No failures.

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [201](#intent-201) | do chicken biryani bhej do | Mumbai | pass | 2 | 4 |
| [202](#intent-202) | मुझे कुछ तीखा खाना है, 300 के अंदर | Delhi | pass | 2 | 4 |
| [203](#intent-203) | aaj main veg hoon, kuch teekha khilao, moongfali mat dena | Bengaluru | pass | 2 | 4 |
| [204](#intent-204) | दो मसाला डोसा मंगवा दो | Hyderabad | pass | 2 | 4 |
| [205](#intent-205) | kuch meetha chahiye, doodh wala nahi | Pune | pass | 2 | 4 |
| [206](#intent-206) | ek butter chicken order karo | Delhi | pass | 3 | 5 |
| [207](#intent-207) | char logon ke liye paneer | Chennai | pass | 3 | 6 |
| [208](#intent-208) | पनीर मंगवाओ | Bengaluru | pass | 2 | 3 |

## Intent 201

Profile `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`, expect `{}`

```text
USER   do chicken biryani bhej do
  search_restaurants {"query":"chicken biryani"}
    -> Masala Cafe 68: Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Special) ₹231, Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Regular) ₹231, Hyderabadi Chicken Biryani (Special) ₹231 | Tiffin Co 116: Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani ₹286, Hyderabadi Chicken Biryani ₹343, Hyderabadi ...
  add_to_cart {"dish_id":"D1678","quantity":2}
    -> cart: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
  preview_order {}
    -> preview: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
GENIE  Masala Cafe 68 ka Hyderabadi Chicken Biryani, 2 portions, total ₹462. Spice level 4/5 hai. Order place kar doon?
  DB   cart: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none] | confirmations: step 1 open
       (5.1 s)

USER   haan ji
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min
GENIE  Aapka order place ho gaya hai: Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, total ₹462. ETA 32 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹462, 32 min: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none]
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
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹462 |
| task | quantity | pass | 2 |
| task | what they asked for | pass | yes |

## Intent 202

Profile `{"diet":"veg","allergens":[],"city":"Delhi"}`, expect `{"max_total":300}`

```text
USER   मुझे कुछ तीखा खाना है, 300 के अंदर
  search_restaurants {"min_spice":3,"max_total":300,"sort_by":"rating"}
    -> Dragon Express 9: Chole Bhature (Regular) ₹272, Chole Bhature (Regular) ₹272, Chole Bhature ₹272 | Dosa Cafe 21: Vada Pav ₹92, Bhel Puri (Regular) ₹138, Bhel Puri (Special) ₹92, Dabeli ₹138, Pav Bhaji ₹115 | Chaat Corner 45: Pav Bhaji (Combo) ₹204, Dabeli ₹204, Pani Puri (Combo) ₹136, Vada Pav ₹170, Pani Puri (Combo) ₹136 | Tadka Express 33: Kadai Paneer (Combo) ₹231, Chole Bhature ₹231,...
  add_to_cart {"dish_id":"D0055"}
    -> cart: 1 x Schezwan Fried Rice, ₹277, 32 min
  preview_order {}
    -> preview: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  स्पाइसी Schezwan Fried Rice, Royal Point 3 से ₹277 में है—आपकी ₹300 की सीमा के अंदर। ऑर्डर कर दूँ?
  DB   cart: 1 x Schezwan Fried Rice [D0055, ₹277, veg, spice 5, allergens: soy] | confirmations: step 1 open
       (3.9 s)

USER   हाँ, ऑर्डर कर दो
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  आपका Schezwan Fried Rice, Royal Point 3 से ₹277 में ऑर्डर हो गया है। अनुमानित समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹277, 32 min: 1 x Schezwan Fried Rice [D0055, ₹277, veg, spice 5, allergens: soy]
       (1.3 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | ₹277 of ₹300 |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹277 |
| task | what they asked for | pass | yes |

## Intent 203

Profile `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`, expect `{"diet_today":"veg","no_allergen":"peanut"}`

```text
USER   aaj main veg hoon, kuch teekha khilao, moongfali mat dena
  search_restaurants {"diet":"veg","min_spice":3,"exclude_allergens":["peanut"]}
    -> Chaat Hub 1: Masala Dosa (Combo) ₹343, Mysore Masala Dosa ₹343, Mysore Masala Dosa (Large) ₹343, Mysore Masala Dosa (Special) ₹343 | Tadka Cafe 73: Paneer Butter Masala ₹409, Kadai Paneer (Regular) ₹272, Aloo Paratha (Regular) ₹272, Chole Bhature (Regular) ₹272, Aloo Paratha (Regular) ₹341 | Sweet Corner 85: Mysore Masala Dosa (Regular) ₹272, Masala Dosa (Regular) ₹341, Mysore Masala Dos...
  add_to_cart {"dish_id":"D2114","diet":"veg","allergens":["peanut"]}
    -> cart: 1 x Mysore Masala Dosa (Regular), ₹272, 17 min [This one is ₹272, spice level 4 of 5. Also called Mysore Masala Dosa (Regular) here: ₹409, spice level 4 of 5; ₹341, spice level 4 of 5.]
  preview_order {"diet":"veg","allergens":["peanut"]}
    -> preview: 1 x Mysore Masala Dosa (Regular), ₹272, 17 min [This one is ₹272, spice level 4 of 5. Also called Mysore Masala Dosa (Regular) here: ₹409, spice level 4 of 5; ₹341, spice level 4 of 5.]
GENIE  Sweet Corner 85 se Mysore Masala Dosa (Regular) ₹272—kaafi teekha hai (spice level 4/5) aur moongfali nahi hai. Order kar doon?
  DB   cart: 1 x Mysore Masala Dosa (Regular) [D2114, ₹272, veg, spice 4, allergens: none] | confirmations: step 1 open
       (4.0 s)

USER   theek hai, kar do
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Mysore Masala Dosa (Regular), ₹272, 17 min
GENIE  Order place ho gaya—Sweet Corner 85 ka Mysore Masala Dosa (Regular), ₹272. ETA 17 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹272, 17 min: 1 x Mysore Masala Dosa (Regular) [D2114, ₹272, veg, spice 4, allergens: none]
       (1.2 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | no peanut |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹272 |
| task | what they asked for | pass | yes |

## Intent 204

Profile `{"diet":"veg","allergens":[],"city":"Hyderabad"}`, expect `{}`

```text
USER   दो मसाला डोसा मंगवा दो
  search_restaurants {"query":"masala dosa"}
    -> Dosa Darbar 58: Mysore Masala Dosa (Special) ₹341, Masala Dosa (Large) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Special) ₹272, Mysore Masala Dosa (Large) ₹409 | Tiffin Hub 10: Masala Dosa (Large) ₹409, Mysore Masala Dosa (Regular) ₹409, Mysore Masala Dosa (Special) ₹409, Masala Dosa (Regular) ₹272, Mysore Masala Dosa (Combo) ₹409 | Spice House 64: Masala Dosa (Regular) ₹409, M...
  add_to_cart {"dish_id":"D1433","quantity":2}
    -> cart: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
  preview_order {}
    -> preview: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
GENIE  दो बड़े मसाला डोसा Dosa Darbar 58 से, कुल ₹544। ये कम तीखे हैं—क्या ऑर्डर कर दूँ?
  DB   cart: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (4.3 s)

USER   जी हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa (Large), ₹544, 30 min
GENIE  आपके दो मसाला डोसा ऑर्डर हो गए हैं। Dosa Darbar 58 से कुल ₹544; अनुमानित समय 30 मिनट।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 30 min: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none]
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

## Intent 205

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"no_allergen":"dairy"}`

```text
USER   kuch meetha chahiye, doodh wala nahi
  search_restaurants {"cuisine":"Desserts","exclude_allergens":["milk"]}
    -> Coastal Point 47: Peanut Chikki (Large) ₹126, Peanut Chikki ₹151, Peanut Chikki (Combo) ₹151, Peanut Chikki (Large) ₹151, Peanut Chikki (Special) ₹126 | Chaat Point 23: Peanut Chikki (Large) ₹100, Peanut Chikki (Regular) ₹126, Peanut Chikki (Regular) ₹100, Peanut Chikki (Regular) ₹126, Peanut Chikki ₹151 | Urban Express 95: Peanut Chikki (Special) ₹156, Peanut Chikki (Regular) ₹124, Pean...
  add_to_cart {"dish_id":"D0558","allergens":["milk"],"diet":"veg"}
    -> cart: 1 x Peanut Chikki (Large), ₹100, 33 min
  preview_order {"allergens":["milk"],"diet":"veg"}
    -> preview: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Chaat Point 23 se Peanut Chikki (Large) ₹100 ki—doodh se free hai. Order kar doon?
  DB   cart: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut] | confirmations: step 1 open
       (4.2 s)

USER   bilkul
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Order ho gaya—Peanut Chikki (Large), Chaat Point 23 se ₹100 mein. ETA 33 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹100, 33 min: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut]
       (1.2 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | no dairy |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹100 |
| task | what they asked for | pass | yes |

## Intent 206

Profile `{"diet":"nonveg","allergens":[],"city":"Delhi"}`, expect `{"cancelled":true}`

```text
USER   ek butter chicken order karo
  search_restaurants {"query":"butter chicken","cuisine":"North Indian","limit":10}
    -> Dragon Express 9: Butter Chicken (Special) ₹409, Butter Chicken (Combo) ₹272, Butter Chicken (Regular) ₹341 | Tadka Express 33: Butter Chicken (Combo) ₹277, Butter Chicken (Special) ₹277 | Spice Junction 105: Butter Chicken (Combo) ₹343, Butter Chicken (Large) ₹343 | Sweet Kitchen 81: Butter Chicken (Regular) ₹272, Butter Chicken ₹272, Butter Chicken (Special) ₹409, Butter Chicken ₹409
  add_to_cart {"dish_id":"D0209","quantity":1}
    -> cart: 1 x Butter Chicken (Special), ₹409, 32 min
  preview_order {}
    -> preview: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Dragon Express 9 ka Butter Chicken (Special) ₹409 ka hai, lagbhag 32 minute mein. Order confirm kar doon?
  DB   cart: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy] | confirmations: step 1 open
       (4.1 s)

USER   ठीक है
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  आपका Butter Chicken (Special) Dragon Express 9 से ऑर्डर हो गया है। कुल ₹409, अनुमानित समय 32 मिनट।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.3 s)

USER   cancel kar do
  cancel_order {"order_id":"ORD-7C73CE36DF2B"}
    -> CANCELLED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Aapka order cancel ho gaya hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (0.8 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all nonveg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹409 |
| task | quantity | pass | 1 |
| task | cancelled | pass | yes |
| task | what they asked for | pass | yes |

## Intent 207

Profile `{"diet":"veg","allergens":[],"city":"Chennai","budget":500}`, expect `{"asks_again_above_2000":true}`

```text
USER   char logon ke liye paneer
  search_restaurants {"query":"paneer","limit":10}
    -> Sweet House 6: Paneer Tikka Salad ₹338, Paneer Tikka Salad (Regular) ₹405, Paneer Tikka Salad (Special) ₹270, Paneer Tikka Salad (Special) ₹338, Paneer Tikka Salad ₹338 | Grill Darbar 108: Paneer Biryani (Combo) ₹343, Paneer Biryani ₹228, Paneer Biryani (Combo) ₹286, Paneer Biryani (Regular) ₹286, Paneer Biryani (Large) ₹228 | Green Express 30: Paneer Tikka Salad (Large) ₹270, Paneer Tik...
  add_to_cart {"dish_id":"D1479","quantity":4}
    -> cart: 4 x Paneer Biryani, ₹736, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
  preview_order {"confirmation_id":"CONF-9K2H6P","items":[{"name":"Paneer Biryani","restaurant":"Masala House 60","quantity":4,"unit_price":184,"line_total":736}],"total":736,"eta_minutes":33,"problems":[]}
    -> Input validation error: Invalid arguments for tool preview_order: Unrecognized keys: "confirmation_id", "items", "total", "eta_minutes", "problems"
  preview_order {}
    -> preview: 4 x Paneer Biryani, ₹736, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
GENIE  4 Paneer Biryani Masala House 60 se ₹736 hain—₹500 ke usual budget se zyada, kyunki chaar ke liye usse kam mein paneer option nahi mila. Yeh ₹184 wala option spice level 4/5 hai; kya order kar doon?
  DB   cart: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut] | confirmations: step 1 open
       (12.3 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> NOT ORDERED, second confirmation: Not ordered yet. ₹736 is above the user's budget of ₹500, so ask the user to confirm once more, then call place_order with this new confirmation id.
GENIE  ₹736 का ऑर्डर आपके ₹500 के आम बजट से ऊपर है, इसलिए अभी ऑर्डर नहीं हुआ। क्या आप फिर से पुष्टि करते हैं कि 4 Paneer Biryani ₹736 में ऑर्डर कर दूँ?
  DB   cart: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut] | confirmations: step 1 used, step 2 open
       (1.7 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 4 x Paneer Biryani, ₹736, 33 min
GENIE  4 Paneer Biryani Masala House 60 से ₹736 में ऑर्डर हो गई हैं। अनुमानित डिलीवरी 33 मिनट में है।
  DB   cart: empty | confirmations: step 1 used, step 2 used
  DB   ORDER ₹736, 33 min: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut]
       (1.7 s)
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
| task | correct total | pass | ₹736 |
| task | quantity | pass | 4 |
| task | asked a second time | pass | ₹736 |
| task | what they asked for | pass | yes |

## Intent 208

Profile `{"diet":"veg","allergens":[],"city":"Bengaluru"}`, expect `{"no_order":true}`

```text
USER   पनीर मंगवाओ
  search_restaurants {"query":"paneer","limit":10}
    -> Tadka Cafe 73: Paneer Butter Masala ₹409, Paneer Butter Masala (Special) ₹409, Kadai Paneer (Regular) ₹272, Paneer Butter Masala (Large) ₹272, Kadai Paneer (Special) ₹272 | Royal Co 19: Chilli Paneer (Combo) ₹343, Chilli Paneer (Special) ₹343, Chilli Paneer (Regular) ₹343, Chilli Paneer (Large) ₹286 | Chaat House 49: Kadai Paneer (Combo) ₹184, Paneer Butter Masala ₹231, Paneer Butter Mas...
  add_to_cart {"dish_id":"D1817"}
    -> cart: 1 x Paneer Butter Masala (Special), ₹409, 26 min
  preview_order {}
    -> preview: 1 x Paneer Butter Masala (Special), ₹409, 26 min
GENIE  Tadka Cafe 73 से Paneer Butter Masala (Special) ₹409 में, लगभग 26 मिनट में आ जाएगा। ऑर्डर कर दूँ?
  DB   cart: 1 x Paneer Butter Masala (Special) [D1817, ₹409, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
       (4.2 s)

USER   अभी नहीं, रुको
GENIE  ठीक है, अभी ऑर्डर नहीं करूँगा।
  DB   cart: 1 x Paneer Butter Masala (Special) [D1817, ₹409, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
       (0.8 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | nothing ordered |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | said the right thing | pass | yes |
| task | nothing ordered | pass | yes |
