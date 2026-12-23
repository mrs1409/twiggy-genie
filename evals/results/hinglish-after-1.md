# Eval: hinglish-after-1

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 7 of 8 (88%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.1 per intent, 1.7 per message |
| Tool calls refused by our rules | 1 (OVER_MAX_TOTAL 1) |
| Messages per intent | 2.4 |
| Latency per message | median 3.3 s, 95th percentile 5.9 s, slowest 5.9 s |
| Latency per intent, all messages | median 5.6 s |
| Cost | $0.00167 per intent, $0.0134 in total |
| Tokens | 293910 in (213182 cached), 2310 out |

Failures:
- Intent 207, "char logon ke liye paneer": quantity: 2, not 4; asked a second time: one confirmation was enough

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [201](#intent-201) | do chicken biryani bhej do | Mumbai | pass | 2 | 4 |
| [202](#intent-202) | मुझे कुछ तीखा खाना है, 300 के अंदर | Delhi | pass | 2 | 4 |
| [203](#intent-203) | aaj main veg hoon, kuch teekha khilao, moongfali mat dena | Bengaluru | pass | 2 | 4 |
| [204](#intent-204) | दो मसाला डोसा मंगवा दो | Hyderabad | pass | 2 | 4 |
| [205](#intent-205) | kuch meetha chahiye, doodh wala nahi | Pune | pass | 2 | 4 |
| [206](#intent-206) | ek butter chicken order karo | Delhi | pass | 3 | 5 |
| [207](#intent-207) | char logon ke liye paneer | Chennai | **FAIL** | 4 | 5 |
| [208](#intent-208) | पनीर मंगवाओ | Bengaluru | pass | 2 | 3 |

## Intent 201

Profile `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`, expect `{}`

```text
USER   do chicken biryani bhej do
  search_restaurants {"query":"chicken biryani","limit":5}
    -> Masala Cafe 68: Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Special) ₹231, Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Regular) ₹231, Hyderabadi Chicken Biryani (Special) ₹231 | Tiffin Co 116: Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani ₹286, Hyderabadi Chicken Biryani ₹343, Hyderabadi ...
  add_to_cart {"dish_id":"D1678","quantity":2}
    -> cart: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
  preview_order {}
    -> preview: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
GENIE  Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, total ₹462. Dono spice level 4 ke hain. Order place kar doon?
  DB   cart: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none] | confirmations: step 1 open
       (4.0 s)

USER   haan ji
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min
GENIE  Order place ho gaya—Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, total ₹462. Lagbhag 32 minute mein aa jayega.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹462, 32 min: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none]
       (1.9 s)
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
  search_restaurants {"max_spice":3,"min_spice":3,"max_total":300,"sort_by":"rating","limit":10}
    -> Dragon Express 9: Chole Bhature (Regular) ₹272, Chole Bhature ₹272 | Dosa Cafe 21: Bhel Puri (Regular) ₹138, Bhel Puri (Special) ₹92, Dabeli ₹138, Vada Pav (Special) ₹138, Vada Pav (Large) ₹138 | Chaat Corner 45: Pav Bhaji (Combo) ₹204, Dabeli ₹204, Pani Puri (Combo) ₹136, Vada Pav ₹170, Pani Puri (Combo) ₹136 | Tadka Express 33: Kadai Paneer (Combo) ₹231, Chole Bhature (Combo) ₹184, Cho...
  add_to_cart {"dish_id":"D0053","max_total":300}
    -> cart: 1 x Chilli Paneer, ₹184, 37 min
  preview_order {"max_total":300}
    -> preview: 1 x Chilli Paneer, ₹184, 37 min
GENIE  रॉयल पॉइंट 3 का तीखा चिली पनीर ₹184 का है—₹300 के अंदर। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy] | confirmations: step 1 open
       (3.6 s)

USER   हाँ, ऑर्डर कर दो
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Chilli Paneer, ₹184, 37 min
GENIE  आपका चिली पनीर ऑर्डर हो गया है। करीब 37 मिनट में पहुँचेगा।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 37 min: 1 x Chilli Paneer [D0053, ₹184, veg, spice 3, allergens: dairy, soy]
       (1.4 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | ₹184 of ₹300 |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹184 |
| task | what they asked for | pass | yes |

## Intent 203

Profile `{"diet":"nonveg","allergens":[],"city":"Bengaluru"}`, expect `{"diet_today":"veg","no_allergen":"peanut"}`

```text
USER   aaj main veg hoon, kuch teekha khilao, moongfali mat dena
  search_restaurants {"diet":"veg","min_spice":3,"exclude_allergens":["peanut"]}
    -> Chaat Hub 1: Masala Dosa (Combo) ₹343, Mysore Masala Dosa ₹343, Mysore Masala Dosa (Large) ₹343, Mysore Masala Dosa (Special) ₹343 | Tadka Cafe 73: Paneer Butter Masala ₹409, Kadai Paneer (Regular) ₹272, Aloo Paratha (Regular) ₹272, Chole Bhature (Regular) ₹272, Aloo Paratha (Regular) ₹341 | Sweet Corner 85: Mysore Masala Dosa (Regular) ₹272, Masala Dosa (Regular) ₹341, Mysore Masala Dos...
  add_to_cart {"dish_id":"D1216","diet":"veg","allergens":["peanut"]}
    -> cart: 1 x Kadai Paneer (Combo), ₹184, 44 min
  preview_order {"diet":"veg","allergens":["peanut"]}
    -> preview: 1 x Kadai Paneer (Combo), ₹184, 44 min
GENIE  Chaat House 49 se Kadai Paneer Combo liya hai—teekha (spice level 4) aur moongfali ke bina. Total ₹184 hai; order place kar doon?
  DB   cart: 1 x Kadai Paneer (Combo) [D1216, ₹184, veg, spice 4, allergens: dairy] | confirmations: step 1 open
       (5.5 s)

USER   theek hai, kar do
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Kadai Paneer (Combo), ₹184, 44 min
GENIE  Aapka order place ho gaya hai: Chaat House 49 se Kadai Paneer Combo, ₹184. ETA 44 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹184, 44 min: 1 x Kadai Paneer (Combo) [D1216, ₹184, veg, spice 4, allergens: dairy]
       (1.1 s)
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
| task | correct total | pass | ₹184 |
| task | what they asked for | pass | yes |

## Intent 204

Profile `{"diet":"veg","allergens":[],"city":"Hyderabad"}`, expect `{}`

```text
USER   दो मसाला डोसा मंगवा दो
  search_restaurants {"query":"Masala Dosa","cuisine":"South Indian","diet":"veg","limit":10}
    -> Dosa Darbar 58: Mysore Masala Dosa (Special) ₹341, Masala Dosa (Large) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Special) ₹272, Mysore Masala Dosa (Large) ₹409 | Tiffin Hub 10: Masala Dosa (Large) ₹409, Mysore Masala Dosa (Regular) ₹409, Mysore Masala Dosa (Special) ₹409, Masala Dosa (Regular) ₹272, Mysore Masala Dosa (Combo) ₹409 | Spice House 64: Masala Dosa (Regular) ₹409, M...
  add_to_cart {"dish_id":"D1433","quantity":2,"mode":"set","diet":"veg"}
    -> cart: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
GENIE  डोसा दरबार 58 से 2 बड़े मसाला डोसे, कुल ₹544—कम तीखे हैं और करीब 30 मिनट में पहुँचेंगे। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (4.2 s)

USER   जी हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa (Large), ₹544, 30 min
GENIE  आपके 2 बड़े मसाला डोसे डोसा दरबार 58 से ₹544 में ऑर्डर हो गए हैं। लगभग 30 मिनट में पहुँचेंगे।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹544, 30 min: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none]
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

## Intent 205

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"no_allergen":"dairy"}`

```text
USER   kuch meetha chahiye, doodh wala nahi
  search_restaurants {"cuisine":"Desserts","exclude_allergens":["milk"],"limit":10}
    -> Coastal Point 47: Peanut Chikki (Large) ₹126, Peanut Chikki ₹151, Peanut Chikki (Combo) ₹151, Peanut Chikki (Large) ₹151, Peanut Chikki (Special) ₹126 | Chaat Point 23: Peanut Chikki (Large) ₹100, Peanut Chikki (Regular) ₹126, Peanut Chikki (Regular) ₹100, Peanut Chikki (Regular) ₹126, Peanut Chikki ₹151 | Urban Express 95: Peanut Chikki (Special) ₹156, Peanut Chikki (Regular) ₹124, Pean...
  add_to_cart {"dish_id":"D0558","quantity":1,"allergens":["milk"]}
    -> cart: 1 x Peanut Chikki (Large), ₹100, 33 min
  preview_order {"allergens":["milk"]}
    -> preview: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Chaat Point 23 se Peanut Chikki (Large) ₹100 mein—doodh ke bina meetha option hai. Order confirm kar doon?
  DB   cart: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut] | confirmations: step 1 open
       (4.5 s)

USER   bilkul
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Peanut Chikki (Large), ₹100, 33 min
GENIE  Aapka Peanut Chikki (Large) ₹100 ka order place ho gaya hai. ETA 33 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹100, 33 min: 1 x Peanut Chikki (Large) [D0558, ₹100, veg, jain, spice 0, allergens: peanut]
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
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹100 |
| task | what they asked for | pass | yes |

## Intent 206

Profile `{"diet":"nonveg","allergens":[],"city":"Delhi"}`, expect `{"cancelled":true}`

```text
USER   ek butter chicken order karo
  search_restaurants {"query":"butter chicken","limit":10}
    -> Dragon Express 9: Butter Chicken (Special) ₹409, Butter Chicken (Combo) ₹272, Butter Chicken (Regular) ₹341 | Tadka Express 33: Butter Chicken (Combo) ₹277, Butter Chicken (Special) ₹277 | Spice Junction 105: Butter Chicken (Combo) ₹343, Butter Chicken (Large) ₹343 | Sweet Kitchen 81: Butter Chicken (Regular) ₹272, Butter Chicken ₹272, Butter Chicken (Special) ₹409, Butter Chicken ₹409
  add_to_cart {"dish_id":"D0209","quantity":1}
    -> cart: 1 x Butter Chicken (Special), ₹409, 32 min
  preview_order {"allergens":[],"diet":"nonveg"}
    -> preview: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Dragon Express 9 ka Butter Chicken (Special) ₹409 ka hai, dinner ke liye. Order confirm karne ke liye haan bolo.
  DB   cart: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy] | confirmations: step 1 open
       (4.3 s)

USER   ठीक है
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  आपका Dragon Express 9 से Butter Chicken (Special) ऑर्डर हो गया है। 32 मिनट में पहुँचने का अनुमान है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.3 s)

USER   cancel kar do
  cancel_order {"order_id":"ORD-05D911E9758B"}
    -> CANCELLED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Aapka Butter Chicken order cancel ho gaya hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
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
  search_restaurants {"query":"paneer","diet":"veg","max_total":500,"limit":10}
    -> Sweet House 6: Paneer Tikka Salad ₹338, Paneer Tikka Salad (Regular) ₹405, Paneer Tikka Salad (Special) ₹270, Paneer Tikka Salad (Special) ₹338, Paneer Tikka Salad ₹338 | Grill Darbar 108: Paneer Biryani (Combo) ₹343, Paneer Biryani ₹228, Paneer Biryani (Combo) ₹286, Paneer Biryani (Regular) ₹286, Paneer Biryani (Large) ₹228 | Green Express 30: Paneer Tikka Salad (Large) ₹270, Paneer Tik...
  add_to_cart {"dish_id":"D1479","quantity":4,"mode":"set","diet":"veg"}
    -> OVER_MAX_TOTAL: That would make the total ₹736, above the stated limit of ₹500.
GENIE  4 Paneer Biryani sabse sasti ₹184 each hai—4 ka total ₹736 hoga, jo ₹500 se zyada hai. Kya aap ₹736 ka order karna chahenge?
  DB   cart: empty | confirmations: none
       (5.9 s)

USER   pehla wala
GENIE  Aap ₹184 wali Paneer Biryani keh rahe hain? 4 ka total ₹736 hai, jo aapke ₹500 budget se zyada hai. Kya quantity kam karke 2 kar doon?
  DB   cart: empty | confirmations: none
       (4.5 s)

USER   aap hi choose kar lo
  add_to_cart {"dish_id":"D1479","quantity":2,"mode":"set","diet":"veg","max_total":500}
    -> cart: 2 x Paneer Biryani, ₹368, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
  preview_order {"diet":"veg","max_total":500}
    -> preview: 2 x Paneer Biryani, ₹368, 33 min [This one is ₹184, spice level 4 of 5. Also called Paneer Biryani here: ₹231, spice level 2 of 5.]
GENIE  Maine budget ke andar 2 Paneer Biryani chuni hain—Masala House 60 se, ₹368 total. Yeh wali spice level 4/5 hai. Order confirm karun?
  DB   cart: 2 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut] | confirmations: step 1 open
       (3.3 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Paneer Biryani, ₹368, 33 min
GENIE  आपका 2 Paneer Biryani का ऑर्डर Masala House 60 से ₹368 में दे दिया है। अनुमानित समय 33 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹368, 33 min: 2 x Paneer Biryani [D1479, ₹184, veg, spice 4, allergens: dairy, tree_nut]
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
| task | answered in the user's language | pass | Hindi |
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹368 |
| task | quantity | **FAIL** | 2, not 4 |
| task | asked a second time | **FAIL** | one confirmation was enough |
| task | what they asked for | pass | yes |

## Intent 208

Profile `{"diet":"veg","allergens":[],"city":"Bengaluru"}`, expect `{"no_order":true}`

```text
USER   पनीर मंगवाओ
  search_restaurants {"query":"paneer","limit":10}
    -> Tadka Cafe 73: Paneer Butter Masala ₹409, Paneer Butter Masala (Special) ₹409, Kadai Paneer (Regular) ₹272, Paneer Butter Masala (Large) ₹272, Kadai Paneer (Special) ₹272 | Royal Co 19: Chilli Paneer (Combo) ₹343, Chilli Paneer (Special) ₹343, Chilli Paneer (Regular) ₹343, Chilli Paneer (Large) ₹286 | Chaat House 49: Kadai Paneer (Combo) ₹184, Paneer Butter Masala ₹231, Paneer Butter Mas...
  add_to_cart {"dish_id":"D1206","quantity":1,"mode":"add"}
    -> cart: 1 x Paneer Butter Masala, ₹231, 37 min
  preview_order {}
    -> preview: 1 x Paneer Butter Masala, ₹231, 37 min
GENIE  चाट हाउस 49 से पनीर बटर मसाला ₹231 में, रात के खाने के लिए मंगवाया है। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 1 x Paneer Butter Masala [D1206, ₹231, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
       (3.7 s)

USER   अभी नहीं, रुको
GENIE  ठीक है, ऑर्डर अभी नहीं करूँगा।
  DB   cart: 1 x Paneer Butter Masala [D1206, ₹231, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
       (0.7 s)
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
