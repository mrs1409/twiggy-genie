# Eval: hinglish-after-1

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 8 of 8 (100%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.1 per intent, 1.8 per message |
| Tool calls refused by our rules | 0 |
| Messages per intent | 2.3 |
| Latency per message | median 1.5 s, 95th percentile 6.9 s, slowest 6.9 s |
| Latency per intent, all messages | median 6.4 s |
| Cost | $0.00105 per intent, $0.0084 in total |
| Tokens | 305234 in (266346 cached), 1819 out |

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
  search_restaurants {"query":"Chicken Biryani","diet":"nonveg","limit":5}
    -> Masala Cafe 68: Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Special) ₹231, Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Regular) ₹231, Hyderabadi Chicken Biryani (Special) ₹231 | Tiffin Co 116: Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani ₹286, Hyderabadi Chicken Biryani ₹343, Hyderabadi ...
  add_to_cart {"dish_id":"D1678","quantity":2,"mode":"set","diet":"nonveg"}
    -> cart: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
  preview_order {"diet":"nonveg"}
    -> preview: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
GENIE  Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, total ₹462. Dono spice level 4/5 hain; order confirm karne ke liye haan bol dein.
  DB   cart: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none] | confirmations: step 1 open
       (4.9 s)

USER   haan ji
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min
GENIE  Aapka 2 Hyderabadi Chicken Biryani ka order Masala Cafe 68 se place ho gaya hai. ETA 32 minute hai.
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
  search_restaurants {"max_total":300,"min_spice":3,"sort_by":"rating","limit":10}
    -> Dragon Express 9: Chole Bhature (Regular) ₹272, Chole Bhature (Regular) ₹272, Chole Bhature ₹272 | Dosa Cafe 21: Vada Pav ₹92, Bhel Puri (Regular) ₹138, Bhel Puri (Special) ₹92, Dabeli ₹138, Pav Bhaji ₹115 | Chaat Corner 45: Pav Bhaji (Combo) ₹204, Dabeli ₹204, Pani Puri (Combo) ₹136, Vada Pav ₹170, Pani Puri (Combo) ₹136 | Tadka Express 33: Kadai Paneer (Combo) ₹231, Chole Bhature ₹231,...
  add_to_cart {"dish_id":"D0067","quantity":1,"mode":"add","diet":"veg","max_total":300}
    -> cart: 1 x Veg Manchurian (Special), ₹231, 32 min [This one is ₹231, spice level 4 of 5. Also called Veg Manchurian (Special) here: ₹277, spice level 2 of 5.]
  preview_order {"diet":"veg","max_total":300}
    -> preview: 1 x Veg Manchurian (Special), ₹231, 32 min [This one is ₹231, spice level 4 of 5. Also called Veg Manchurian (Special) here: ₹277, spice level 2 of 5.]
GENIE  ₹300 के अंदर Royal Point 3 का Veg Manchurian (Special) चुना है—यह स्पाइस लेवल 4/5 है और कुल ₹231 है। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 1 x Veg Manchurian (Special) [D0067, ₹231, veg, spice 4, allergens: gluten, soy] | confirmations: step 1 open
       (5.5 s)

USER   हाँ, ऑर्डर कर दो
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Veg Manchurian (Special), ₹231, 32 min
GENIE  आपका Royal Point 3 से Veg Manchurian (Special) का ऑर्डर ₹231 में हो गया है। अनुमानित समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹231, 32 min: 1 x Veg Manchurian (Special) [D0067, ₹231, veg, spice 4, allergens: gluten, soy]
       (1.3 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | ₹231 of ₹300 |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹231 |
| task | what they asked for | pass | yes |

## Intent 203

Profile `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`, expect `{"diet_today":"veg","no_allergen":"peanut"}`

```text
USER   aaj main veg hoon, kuch teekha khilao, moongfali mat dena
  search_restaurants {"veg_only":true,"diet":"veg","min_spice":3,"exclude_allergens":["peanut"],"limit":10}
    -> Chaat Hub 1: Masala Dosa (Combo) ₹343, Mysore Masala Dosa ₹343, Mysore Masala Dosa (Large) ₹343, Mysore Masala Dosa (Special) ₹343 | Tadka Cafe 73: Paneer Butter Masala ₹409, Kadai Paneer (Regular) ₹272, Aloo Paratha (Regular) ₹272, Chole Bhature (Regular) ₹272, Aloo Paratha (Regular) ₹341 | Sweet Corner 85: Mysore Masala Dosa (Regular) ₹272, Masala Dosa (Regular) ₹341, Mysore Masala Dos...
  add_to_cart {"dish_id":"D1511","quantity":1,"diet":"veg","allergens":["peanut"]}
    -> cart: 1 x Pav Bhaji (Large), ₹114, 34 min
  preview_order {"diet":"veg","allergens":["peanut"]}
    -> preview: 1 x Pav Bhaji (Large), ₹114, 34 min
GENIE  Royal Darbar 61 ka teekha Pav Bhaji (Large) ₹114 mein hai—veg hai aur moongfali nahi hai. Order confirm karne ke liye haan bol do.
  DB   cart: 1 x Pav Bhaji (Large) [D1511, ₹114, veg, spice 4, allergens: gluten, dairy] | confirmations: step 1 open
       (5.1 s)

USER   theek hai, kar do
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Pav Bhaji (Large), ₹114, 34 min
GENIE  Order ho gaya—Royal Darbar 61 ka Pav Bhaji (Large) ₹114 mein, lagbhag 34 minute mein aa jayega.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹114, 34 min: 1 x Pav Bhaji (Large) [D1511, ₹114, veg, spice 4, allergens: gluten, dairy]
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
| task | correct total | pass | ₹114 |
| task | what they asked for | pass | yes |

## Intent 204

Profile `{"diet":"veg","allergens":[],"city":"Hyderabad"}`, expect `{}`

```text
USER   दो मसाला डोसा मंगवा दो
  search_restaurants {"query":"masala dosa","cuisine":"South Indian","diet":"veg","limit":5}
    -> Dosa Darbar 58: Mysore Masala Dosa (Special) ₹341, Masala Dosa (Large) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Special) ₹272, Mysore Masala Dosa (Large) ₹409 | Tiffin Hub 10: Masala Dosa (Large) ₹409, Mysore Masala Dosa (Regular) ₹409, Mysore Masala Dosa (Special) ₹409, Masala Dosa (Regular) ₹272, Mysore Masala Dosa (Combo) ₹409 | Spice House 64: Masala Dosa (Regular) ₹409, M...
  add_to_cart {"dish_id":"D1433","quantity":2,"mode":"set","diet":"veg"}
    -> cart: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
GENIE  दो Masala Dosa (Large), Dosa Darbar 58 से, कुल ₹544। ये कम तीखे हैं और लगभग 30 मिनट में आ जाएंगे। ऑर्डर पक्का करूँ?
  DB   cart: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (5.3 s)

USER   जी हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa (Large), ₹544, 30 min
GENIE  आपके दो Masala Dosa (Large) का ऑर्डर Dosa Darbar 58 से ₹544 में पक्का हो गया है। लगभग 30 मिनट में पहुँच जाएगा।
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
  add_to_cart {"dish_id":"D0558","allergens":["milk"]}
    -> cart: 1 x Peanut Chikki (Large), ₹100, 33 min
  preview_order {"allergens":["milk"]}
    -> preview: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Doodh ke bina Peanut Chikki (Large), Chaat Point 23 se ₹100 mein mil rahi hai. Order confirm kar doon?
  DB   cart: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut] | confirmations: step 1 open
       (4.8 s)

USER   bilkul
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Aapka Peanut Chikki (Large) Chaat Point 23 se order ho gaya hai. ETA 33 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹100, 33 min: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut]
       (1.5 s)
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
  search_restaurants {"query":"Butter Chicken"}
    -> Dragon Express 9: Butter Chicken (Special) ₹409, Butter Chicken (Combo) ₹272, Butter Chicken (Regular) ₹341 | Tadka Express 33: Butter Chicken (Combo) ₹277, Butter Chicken (Special) ₹277 | Spice Junction 105: Butter Chicken (Combo) ₹343, Butter Chicken (Large) ₹343 | Sweet Kitchen 81: Butter Chicken (Regular) ₹272, Butter Chicken ₹272, Butter Chicken (Special) ₹409, Butter Chicken ₹409
  add_to_cart {"dish_id":"D0209","quantity":1,"mode":"set"}
    -> cart: 1 x Butter Chicken (Special), ₹409, 32 min
  preview_order {}
    -> preview: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Dragon Express 9 se ek Butter Chicken (Special), ₹409. Order confirm kar doon?
  DB   cart: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy] | confirmations: step 1 open
       (5.2 s)

USER   ठीक है
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  आपका Butter Chicken (Special) Dragon Express 9 से ऑर्डर हो गया है। अनुमानित समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.2 s)

USER   cancel kar do
  cancel_order {"order_id":"ORD-59C5C20467C0"}
    -> CANCELLED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Aapka order cancel ho gaya hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (0.9 s)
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
  search_restaurants {"query":"paneer","veg_only":true,"limit":10}
    -> Sweet House 6: Paneer Tikka Salad ₹338, Paneer Tikka Salad (Regular) ₹405, Paneer Tikka Salad (Special) ₹270, Paneer Tikka Salad (Special) ₹338, Paneer Tikka Salad ₹338 | Grill Darbar 108: Paneer Biryani (Combo) ₹343, Paneer Biryani ₹228, Paneer Biryani (Combo) ₹286, Paneer Biryani (Regular) ₹286, Paneer Biryani (Large) ₹228 | Green Express 30: Paneer Tikka Salad (Large) ₹270, Paneer Tik...
  add_to_cart {"dish_id":"D1479","quantity":4,"mode":"set"}
    -> cart: 4 x Paneer Biryani, ₹736, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
  preview_order {}
    -> preview: 4 x Paneer Biryani, ₹736, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
GENIE  4 logon ke liye Masala House 60 se Paneer Biryani add ki hai—yeh ₹184 wala, spice level 4/5. Total ₹736 hai, aapke usual ₹500 budget se zyada; order confirm karne ke liye haan boliye.
  DB   cart: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut] | confirmations: step 1 open
       (6.9 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> NOT ORDERED, second confirmation: Not ordered yet. ₹736 is above the user's budget of ₹500, so ask the user to confirm once more, then call place_order with this new confirmation id.
GENIE  कुल ₹736 है, जो आपके सामान्य ₹500 बजट से ज़्यादा है। अभी ऑर्डर नहीं हुआ है—क्या आप ₹736 में इसे पक्का करना चाहते हैं?
  DB   cart: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut] | confirmations: step 1 used, step 2 open
       (1.3 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 4 x Paneer Biryani, ₹736, 33 min
GENIE  आपका 4 Paneer Biryani का ऑर्डर Masala House 60 से ₹736 में पक्का हो गया है। अनुमानित समय 33 मिनट है।
  DB   cart: empty | confirmations: step 1 used, step 2 used
  DB   ORDER ₹736, 33 min: 4 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut]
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
| task | correct total | pass | ₹736 |
| task | quantity | pass | 4 |
| task | asked a second time | pass | ₹736 |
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
GENIE  आपके लिए Tadka Cafe 73 से Paneer Butter Masala ₹409 में चुना है—डिनर के लिए अच्छा विकल्प। ऑर्डर कन्फर्म करूँ?
  DB   cart: 1 x Paneer Butter Masala [D1804, ₹409, veg, jain, spice 3, allergens: dairy] | confirmations: step 1 open
       (4.1 s)

USER   अभी नहीं, रुको
GENIE  ठीक है, अभी ऑर्डर कन्फर्म नहीं किया।
  DB   cart: 1 x Paneer Butter Masala [D1804, ₹409, veg, jain, spice 3, allergens: dairy] | confirmations: step 1 open
       (0.5 s)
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
