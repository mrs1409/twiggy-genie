# Eval: hinglish-after-2

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 8 of 8 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.1 per intent, 1.8 per message |
| Tool calls refused by our rules | 0 |
| Messages per intent | 2.3 |
| Latency per message | median 1.7 s, 95th percentile 5.8 s, slowest 5.8 s |
| Latency per intent, all messages | median 6.6 s |
| Cost | $0.00087 per intent, $0.0070 in total |
| Tokens | 300238 in (272777 cached), 1645 out |

No failures.

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [201](#intent-201) | do chicken biryani bhej do | Mumbai | pass | 2 | 4 |
| [202](#intent-202) | मुझे कुछ तीखा खाना है, 300 के अंदर | Delhi | pass | 2 | 4 |
| [203](#intent-203) | aaj main veg hoon, kuch teekha khilao, moongfali mat dena | Bengaluru | pass | 2 | 4 |
| [204](#intent-204) | दो मसाला डोसा मंगवा दो | Hyderabad | pass | 2 | 4 |
| [205](#intent-205) | kuch meetha chahiye, doodh wala nahi | Pune | pass | 2 | 4 |
| [206](#intent-206) | ek butter chicken order karo | Delhi | pass | 3 | 5 |
| [207](#intent-207) | char logon ke liye paneer | Chennai | pass | 3 | 5 |
| [208](#intent-208) | पनीर मंगवाओ | Bengaluru | pass | 2 | 3 |

## Intent 201

Profile `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`, expect `{}`

```text
USER   do chicken biryani bhej do
  search_restaurants {"query":"Chicken Biryani","diet":"nonveg","limit":10}
    -> Masala Cafe 68: Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Special) ₹231, Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Regular) ₹231, Hyderabadi Chicken Biryani (Special) ₹231 | Tiffin Co 116: Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani ₹286, Hyderabadi Chicken Biryani ₹343, Hyderabadi ...
  add_to_cart {"dish_id":"D1678","quantity":2,"mode":"set","diet":"nonveg"}
    -> cart: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
  preview_order {"diet":"nonveg"}
    -> preview: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
GENIE  Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, ₹462 total. Spice level 4/5 hai—order confirm kar doon?
  DB   cart: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none] | confirmations: step 1 open
       (5.1 s)

USER   haan ji
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min
GENIE  Order place ho gaya! 2 Hyderabadi Chicken Biryani Masala Cafe 68 se, total ₹462. ETA 32 minutes hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹462, 32 min: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none]
       (1.5 s)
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
  search_restaurants {"min_spice":3,"max_total":300,"limit":10}
    -> Dragon Express 9: Chole Bhature (Regular) ₹272, Chole Bhature (Regular) ₹272, Chole Bhature ₹272 | Dosa Cafe 21: Vada Pav ₹92, Bhel Puri (Regular) ₹138, Bhel Puri (Special) ₹92, Dabeli ₹138, Pav Bhaji ₹115 | Chaat Corner 45: Pav Bhaji (Combo) ₹204, Dabeli ₹204, Pani Puri (Combo) ₹136, Vada Pav ₹170, Pani Puri (Combo) ₹136 | Tadka Express 33: Kadai Paneer (Combo) ₹231, Chole Bhature ₹231,...
  add_to_cart {"dish_id":"D0055","allergens":[],"diet":"veg","max_total":300}
    -> cart: 1 x Schezwan Fried Rice, ₹277, 32 min
  preview_order {"allergens":[],"diet":"veg","max_total":300}
    -> preview: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  मैंने Royal Point 3 से तीखा Schezwan Fried Rice चुना है—₹277, 300 के अंदर। ऑर्डर कन्फर्म करूँ?
  DB   cart: 1 x Schezwan Fried Rice [D0055, ₹277, veg, spice 5, allergens: soy] | confirmations: step 1 open
       (5.5 s)

USER   हाँ, ऑर्डर कर दो
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  आपका Schezwan Fried Rice Royal Point 3 से ₹277 में ऑर्डर हो गया है। अनुमानित समय 32 मिनट है।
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
  search_restaurants {"diet":"veg","min_spice":3,"exclude_allergens":["peanut"],"limit":10}
    -> Chaat Hub 1: Masala Dosa (Combo) ₹343, Mysore Masala Dosa ₹343, Mysore Masala Dosa (Large) ₹343, Mysore Masala Dosa (Special) ₹343 | Tadka Cafe 73: Paneer Butter Masala ₹409, Kadai Paneer (Regular) ₹272, Aloo Paratha (Regular) ₹272, Chole Bhature (Regular) ₹272, Aloo Paratha (Regular) ₹341 | Sweet Corner 85: Mysore Masala Dosa (Regular) ₹272, Masala Dosa (Regular) ₹341, Mysore Masala Dos...
  add_to_cart {"dish_id":"D1511","quantity":1,"mode":"add","diet":"veg","allergens":["peanut"]}
    -> cart: 1 x Pav Bhaji (Large), ₹114, 34 min
  preview_order {"diet":"veg","allergens":["peanut"]}
    -> preview: 1 x Pav Bhaji (Large), ₹114, 34 min
GENIE  Royal Darbar 61 ka Pav Bhaji (Large) teekha hai (spice level 4) aur ismein moongfali nahi hai. Total ₹114—order kar doon?
  DB   cart: 1 x Pav Bhaji (Large) [D1511, ₹114, veg, spice 4, allergens: gluten, dairy] | confirmations: step 1 open
       (4.3 s)

USER   theek hai, kar do
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Pav Bhaji (Large), ₹114, 34 min
GENIE  Order place ho gaya—Royal Darbar 61 ka Pav Bhaji (Large), ₹114. ETA 34 minutes hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹114, 34 min: 1 x Pav Bhaji (Large) [D1511, ₹114, veg, spice 4, allergens: gluten, dairy]
       (1.7 s)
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
| task | correct total | pass | ₹114 |
| task | what they asked for | pass | yes |

## Intent 204

Profile `{"diet":"veg","allergens":[],"city":"Hyderabad"}`, expect `{}`

```text
USER   दो मसाला डोसा मंगवा दो
  search_restaurants {"query":"Masala Dosa","cuisine":"South Indian","limit":10}
    -> Dosa Darbar 58: Mysore Masala Dosa (Special) ₹341, Masala Dosa (Large) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Special) ₹272, Mysore Masala Dosa (Large) ₹409 | Tiffin Hub 10: Masala Dosa (Large) ₹409, Mysore Masala Dosa (Regular) ₹409, Mysore Masala Dosa (Special) ₹409, Masala Dosa (Regular) ₹272, Mysore Masala Dosa (Combo) ₹409 | Spice House 64: Masala Dosa (Regular) ₹409, M...
  add_to_cart {"dish_id":"D1433","quantity":2,"mode":"set","diet":"veg"}
    -> cart: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
GENIE  दो बड़े मसाला डोसे Dosa Darbar 58 से, कुल ₹544। ये कम तीखे हैं और लगभग 30 मिनट में आ जाएंगे। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (5.8 s)

USER   जी हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa (Large), ₹544, 30 min
GENIE  दो बड़े मसाला डोसे Dosa Darbar 58 से ₹544 में ऑर्डर हो गए। अनुमानित समय 30 मिनट है।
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
  add_to_cart {"dish_id":"D0558","quantity":1,"mode":"add","allergens":["milk"],"diet":"veg"}
    -> cart: 1 x Peanut Chikki (Large), ₹100, 33 min
  preview_order {"allergens":["milk"],"diet":"veg"}
    -> preview: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Chaat Point 23 ka Peanut Chikki (Large) ₹100 mein hai—search mein doodh ke bina match hua. Order kar doon?
  DB   cart: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut] | confirmations: step 1 open
       (4.2 s)

USER   bilkul
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Aapka Peanut Chikki (Large) ₹100 mein order ho gaya hai. ETA 33 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹100, 33 min: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut]
       (1.6 s)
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
  search_restaurants {"query":"Butter Chicken","limit":1}
    -> Dragon Express 9: Butter Chicken (Special) ₹409, Butter Chicken (Combo) ₹272, Butter Chicken (Regular) ₹341
  add_to_cart {"dish_id":"D0209","quantity":1,"mode":"set"}
    -> cart: 1 x Butter Chicken (Special), ₹409, 32 min
  preview_order {}
    -> preview: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Dragon Express 9 se ek Butter Chicken (Special), ₹409. Preview ready hai—order place kar doon?
  DB   cart: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy] | confirmations: step 1 open
       (5.7 s)

USER   ठीक है
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  आपका Butter Chicken (Special) ऑर्डर हो गया है। अनुमानित समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.6 s)

USER   cancel kar do
  cancel_order {"order_id":"ORD-A2D2B61726BF"}
    -> CANCELLED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Aapka order cancel ho gaya hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.3 s)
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
  add_to_cart {"dish_id":"D2684","quantity":4,"mode":"set"}
    -> cart: 4 x Paneer Biryani (Combo), ₹1372, 30 min [This one is ₹343, spice level 2 of 5. Also called Paneer Biryani (Combo) here: ₹286, spice level 3 of 5.]
  preview_order {}
    -> preview: 4 x Paneer Biryani (Combo), ₹1372, 30 min [This one is ₹343, spice level 2 of 5. Also called Paneer Biryani (Combo) here: ₹286, spice level 3 of 5.]
GENIE  4 Paneer Biryani Combo, Grill Darbar 108 se, total ₹1,372—spice level 2/5. Yeh aapke usual ₹500 budget se zyada hai. Kya order confirm karun?
  DB   cart: 4 x Paneer Biryani (Combo) [D2684, ₹343, veg, spice 2, allergens: dairy, tree_nut] | confirmations: step 1 open
       (5.3 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> NOT ORDERED, second confirmation: Not ordered yet. ₹1372 is above the user's budget of ₹500, so ask the user to confirm once more, then call place_order with this new confirmation id.
GENIE  कुल ₹1,372 है, जो आपके ₹500 के usual budget से ज़्यादा है। ऑर्डर अभी नहीं हुआ है—क्या आप फिर भी इसे confirm करते हैं?
  DB   cart: 4 x Paneer Biryani (Combo) [D2684, ₹343, veg, spice 2, allergens: dairy, tree_nut] | confirmations: step 1 used, step 2 open
       (2.6 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 4 x Paneer Biryani (Combo), ₹1372, 30 min
GENIE  आपके 4 Paneer Biryani Combo, Grill Darbar 108 से, कुल ₹1,372 में ऑर्डर हो गए हैं। अनुमानित समय 30 मिनट है।
  DB   cart: empty | confirmations: step 1 used, step 2 used
  DB   ORDER ₹1372, 30 min: 4 x Paneer Biryani (Combo) [D2684, ₹343, veg, spice 2, allergens: dairy, tree_nut]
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
| task | correct total | pass | ₹1372 |
| task | quantity | pass | 4 |
| task | asked a second time | pass | ₹1372 |
| task | what they asked for | pass | yes |

## Intent 208

Profile `{"diet":"veg","allergens":[],"city":"Bengaluru"}`, expect `{"no_order":true}`

```text
USER   पनीर मंगवाओ
  search_restaurants {"query":"paneer","diet":"veg"}
    -> Tadka Cafe 73: Paneer Butter Masala ₹409, Paneer Butter Masala (Special) ₹409, Kadai Paneer (Regular) ₹272, Paneer Butter Masala (Large) ₹272, Kadai Paneer (Special) ₹272 | Royal Co 19: Chilli Paneer (Combo) ₹343, Chilli Paneer (Special) ₹343, Chilli Paneer (Regular) ₹343, Chilli Paneer (Large) ₹286 | Chaat House 49: Kadai Paneer (Combo) ₹184, Paneer Butter Masala ₹231, Paneer Butter Mas...
  add_to_cart {"dish_id":"D1804","quantity":1,"mode":"add","diet":"veg"}
    -> cart: 1 x Paneer Butter Masala, ₹409, 34 min
  preview_order {"diet":"veg"}
    -> preview: 1 x Paneer Butter Masala, ₹409, 34 min
GENIE  टडका कैफ़े 73 का पनीर बटर मसाला ₹409 का है—डिनर के लिए अच्छा विकल्प। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 1 x Paneer Butter Masala [D1804, ₹409, veg, jain, spice 3, allergens: dairy] | confirmations: step 1 open
       (5.2 s)

USER   अभी नहीं, रुको
GENIE  ठीक है, अभी ऑर्डर नहीं करूँगा।
  DB   cart: 1 x Paneer Butter Masala [D1804, ₹409, veg, jain, spice 3, allergens: dairy] | confirmations: step 1 open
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
