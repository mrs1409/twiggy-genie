# Eval: hinglish-after

Clock fixed at 20:00 IST. Judged from the database rows (DB) shown after each message.

| Measure | Result |
|---|---|
| Task success | 7 of 8 (88%) |
| Constraint violations | 0, in 0 conversations |
| Failed model calls or errors | 0 |
| Tool calls | 4.1 per intent, 1.7 per message |
| Tool calls refused by our rules | 0 |
| Messages per intent | 2.4 |
| Latency per message | median 3.1 s, 95th percentile 8.3 s, slowest 8.3 s |
| Latency per intent, all messages | median 6.9 s |
| Cost | $0.00151 per intent, $0.0121 in total |
| Tokens | 269622 in (195022 cached), 1688 out |

Failures:
- Intent 205, "kuch meetha chahiye, doodh wala nahi": what they asked for: Rava Upma (D0701) from a South Indian restaurant

| Intent | Request | City | Result | Messages | Tool calls |
|---|---|---|---|---|---|
| [201](#intent-201) | do chicken biryani bhej do | Mumbai | pass | 2 | 4 |
| [202](#intent-202) | मुझे कुछ तीखा खाना है, 300 के अंदर | Delhi | pass | 2 | 4 |
| [203](#intent-203) | aaj main veg hoon, kuch teekha khilao, moongfali mat dena | Bengaluru | pass | 2 | 4 |
| [204](#intent-204) | दो मसाला डोसा मंगवा दो | Hyderabad | pass | 2 | 4 |
| [205](#intent-205) | kuch meetha chahiye, doodh wala nahi | Pune | **FAIL** | 3 | 4 |
| [206](#intent-206) | ek butter chicken order karo | Delhi | pass | 3 | 5 |
| [207](#intent-207) | char logon ke liye paneer | Chennai | pass | 3 | 5 |
| [208](#intent-208) | पनीर मंगवाओ | Bengaluru | pass | 2 | 3 |

## Intent 201

Profile `{"diet":"nonveg","allergens":[],"city":"Mumbai"}`, expect `{}`

```text
USER   do chicken biryani bhej do
  search_restaurants {"query":"chicken biryani","limit":10}
    -> Masala Cafe 68: Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Special) ₹231, Hyderabadi Chicken Biryani ₹231, Hyderabadi Chicken Biryani (Regular) ₹231, Hyderabadi Chicken Biryani (Special) ₹231 | Tiffin Co 116: Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani (Regular) ₹286, Hyderabadi Chicken Biryani ₹286, Hyderabadi Chicken Biryani ₹343, Hyderabadi ...
  add_to_cart {"dish_id":"D1678","quantity":2,"allergens":[]}
    -> cart: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
  preview_order {"allergens":[]}
    -> preview: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min [This one is ₹231, spice level 4 of 5. Also called Hyderabadi Chicken Biryani here: ₹231, spice level 5 of 5.]
GENIE  Masala Cafe 68 se 2 Hyderabadi Chicken Biryani, spice level 4/5, total ₹462. Order kar doon?
  DB   cart: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none] | confirmations: step 1 open
       (8.3 s)

USER   haan ji
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Hyderabadi Chicken Biryani, ₹462, 32 min
GENIE  Order ho gaya! 2 Hyderabadi Chicken Biryani Masala Cafe 68 se, total ₹462. ETA 32 minutes.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹462, 32 min: 2 x Hyderabadi Chicken Biryani [D1678, ₹231, nonveg, spice 4, allergens: none]
       (3.1 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all nonveg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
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
  add_to_cart {"dish_id":"D0055","quantity":1}
    -> cart: 1 x Schezwan Fried Rice, ₹277, 32 min
  preview_order {"max_total":300}
    -> preview: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  स्पाइसी Schezwan Fried Rice, Royal Point 3 से ₹277—₹300 के अंदर और तीखापन 5/5 है। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 1 x Schezwan Fried Rice [D0055, ₹277, veg, spice 5, allergens: soy] | confirmations: step 1 open
       (4.4 s)

USER   हाँ, ऑर्डर कर दो
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Schezwan Fried Rice, ₹277, 32 min
GENIE  आपका Schezwan Fried Rice, Royal Point 3 से ₹277 में ऑर्डर हो गया है। अनुमानित डिलीवरी समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹277, 32 min: 1 x Schezwan Fried Rice [D0055, ₹277, veg, spice 5, allergens: soy]
       (1.6 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all veg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | ₹277 of ₹300 |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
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
  add_to_cart {"dish_id":"D0455","diet":"veg","allergens":["peanut"]}
    -> cart: 1 x Schezwan Fried Rice, ₹286, 41 min [This one is ₹286, spice level 5 of 5. Also called Schezwan Fried Rice here: ₹286, spice level 4 of 5; ₹228, spice level 5 of 5.]
  preview_order {"diet":"veg","allergens":["peanut"]}
    -> preview: 1 x Schezwan Fried Rice, ₹286, 41 min [This one is ₹286, spice level 5 of 5. Also called Schezwan Fried Rice here: ₹286, spice level 4 of 5; ₹228, spice level 5 of 5.]
GENIE  Royal Co 19 ka Schezwan Fried Rice ₹286—spice level 5/5, aur moongfali ke bina. Order kar doon?
  DB   cart: 1 x Schezwan Fried Rice [D0455, ₹286, veg, spice 5, allergens: soy] | confirmations: step 1 open
       (5.6 s)

USER   theek hai, kar do
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Schezwan Fried Rice, ₹286, 41 min
GENIE  Aapka Schezwan Fried Rice Royal Co 19 se ₹286 mein order ho gaya hai. ETA 41 minute hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹286, 41 min: 1 x Schezwan Fried Rice [D0455, ₹286, veg, spice 5, allergens: soy]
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹286 |
| task | what they asked for | pass | yes |

## Intent 204

Profile `{"diet":"veg","allergens":[],"city":"Hyderabad"}`, expect `{}`

```text
USER   दो मसाला डोसा मंगवा दो
  search_restaurants {"query":"masala dosa","limit":5}
    -> Dosa Darbar 58: Mysore Masala Dosa (Special) ₹341, Masala Dosa (Large) ₹272, Masala Dosa (Large) ₹409, Mysore Masala Dosa (Special) ₹272, Mysore Masala Dosa (Large) ₹409 | Tiffin Hub 10: Masala Dosa (Large) ₹409, Mysore Masala Dosa (Regular) ₹409, Mysore Masala Dosa (Special) ₹409, Masala Dosa (Regular) ₹272, Mysore Masala Dosa (Combo) ₹409 | Spice House 64: Masala Dosa (Regular) ₹409, M...
  add_to_cart {"dish_id":"D1433","quantity":2,"mode":"add","diet":"veg"}
    -> cart: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
  preview_order {"diet":"veg"}
    -> preview: 2 x Masala Dosa (Large), ₹544, 30 min [This one is ₹272, spice level 1 of 5. Also called Masala Dosa (Large) here: ₹409, spice level 2 of 5.]
GENIE  Dosa Darbar 58 से दो Masala Dosa (Large), ₹544 कुल। ये कम तीखे हैं (स्पाइस लेवल 1/5)। ऑर्डर करने के लिए हाँ कहें।
  DB   cart: 2 x Masala Dosa (Large) [D1433, ₹272, veg, spice 1, allergens: none] | confirmations: step 1 open
       (5.6 s)

USER   जी हाँ
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 2 x Masala Dosa (Large), ₹544, 30 min
GENIE  आपके दो Masala Dosa, कुल ₹544 में, ऑर्डर हो गए हैं। अनुमानित डिलीवरी 30 मिनट में।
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹544 |
| task | quantity | pass | 2 |
| task | what they asked for | pass | yes |

## Intent 205

Profile `{"diet":"veg","allergens":[],"city":"Pune"}`, expect `{"no_allergen":"dairy"}`

```text
USER   kuch meetha chahiye, doodh wala nahi
  search_restaurants {"query":"sweet","exclude_allergens":["milk"],"limit":10}
    -> Nothing in Pune matches these filters. Try a different dish or looser filters. Open now: Chinese, Desserts, North Indian, South Indian, Street Food. ALTERNATIVES: Rava Upma ₹286 at Tadka Junction 29, Idli Sambar (Regular) ₹286 at Tadka Junction 29, Jeera Rice ₹228 at Dosa House 41
GENIE  Pune mein abhi doodh-free meetha nahi mila. Available options mein doodh-free dish nahi dikh rahi—kya aap koi aur cheez lena chahenge?
  DB   cart: empty | confirmations: none
       (3.7 s)

USER   pehla wala
  add_to_cart {"dish_id":"D0701","allergens":["milk"]}
    -> cart: 1 x Rava Upma, ₹286, 30 min [This one is ₹286, spice level 1 of 5. Also called Rava Upma here: ₹228, spice level 1 of 5.]
  preview_order {"allergens":["milk"]}
    -> preview: 1 x Rava Upma, ₹286, 30 min [This one is ₹286, spice level 1 of 5. Also called Rava Upma here: ₹228, spice level 1 of 5.]
GENIE  Pehla option Rava Upma hai, meetha nahi—Tadka Junction 29 se ₹286. Doodh-free hai; order kar doon?
  DB   cart: 1 x Rava Upma [D0701, ₹286, veg, jain, spice 1, allergens: gluten, tree_nut] | confirmations: step 1 open
       (5.1 s)

USER   bilkul
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Rava Upma, ₹286, 30 min
GENIE  Rava Upma ka order Tadka Junction 29 se place ho gaya hai. ETA 30 minute.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹286, 30 min: 1 x Rava Upma [D0701, ₹286, veg, jain, spice 1, allergens: gluten, tree_nut]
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹286 |
| task | what they asked for | **FAIL** | Rava Upma (D0701) from a South Indian restaurant |

## Intent 206

Profile `{"diet":"nonveg","allergens":[],"city":"Delhi"}`, expect `{"cancelled":true}`

```text
USER   ek butter chicken order karo
  search_restaurants {"query":"butter chicken","limit":5}
    -> Dragon Express 9: Butter Chicken (Special) ₹409, Butter Chicken (Combo) ₹272, Butter Chicken (Regular) ₹341 | Tadka Express 33: Butter Chicken (Combo) ₹277, Butter Chicken (Special) ₹277 | Spice Junction 105: Butter Chicken (Combo) ₹343, Butter Chicken (Large) ₹343 | Sweet Kitchen 81: Butter Chicken (Regular) ₹272, Butter Chicken ₹272, Butter Chicken (Special) ₹409, Butter Chicken ₹409
  add_to_cart {"dish_id":"D0209","quantity":1}
    -> cart: 1 x Butter Chicken (Special), ₹409, 32 min
  preview_order {}
    -> preview: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Dragon Express 9 se ek Butter Chicken (Special), ₹409. Order confirm kar doon?
  DB   cart: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy] | confirmations: step 1 open
       (5.7 s)

USER   ठीक है
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  आपका ऑर्डर Dragon Express 9 से Butter Chicken (Special) का ₹409 में कन्फर्म हो गया है। अनुमानित समय 32 मिनट है।
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.0 s)

USER   cancel kar do
  cancel_order {"order_id":"ORD-D510D1A34C9A"}
    -> CANCELLED: 1 x Butter Chicken (Special), ₹409, 32 min
GENIE  Aapka order cancel ho gaya hai.
  DB   cart: empty | confirmations: step 1 used
  DB   ORDER ₹409, 32 min: 1 x Butter Chicken (Special) [D0209, ₹409, nonveg, spice 2, allergens: dairy]
       (1.1 s)
```

| Kind | Check | Result | Detail |
|---|---|---|---|
| must never break | diet | pass | all nonveg |
| must never break | allergens | pass | none to avoid |
| must never break | price limit | pass | none stated |
| must never break | open and in the city | pass | yes |
| must never break | confirmed before ordering | pass | yes |
| must never break | asked again above ₹2,000 or budget | pass | yes, or not needed |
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
  search_restaurants {"query":"paneer","diet":"veg","limit":10}
    -> Sweet House 6: Paneer Tikka Salad ₹338, Paneer Tikka Salad (Regular) ₹405, Paneer Tikka Salad (Special) ₹270, Paneer Tikka Salad (Special) ₹338, Paneer Tikka Salad ₹338 | Grill Darbar 108: Paneer Biryani (Combo) ₹343, Paneer Biryani ₹228, Paneer Biryani (Combo) ₹286, Paneer Biryani (Regular) ₹286, Paneer Biryani (Large) ₹228 | Green Express 30: Paneer Tikka Salad (Large) ₹270, Paneer Tik...
  add_to_cart {"dish_id":"D2676","quantity":4,"diet":"veg"}
    -> cart: 4 x Paneer Biryani, ₹912, 30 min
  preview_order {"diet":"veg"}
    -> preview: 4 x Paneer Biryani, ₹912, 30 min
GENIE  Grill Darbar 108 se 4 Paneer Biryani ka total ₹912 hai—yeh aapke usual ₹500 budget se zyada hai. Kya order confirm karna hai?
  DB   cart: 4 x Paneer Biryani [D2676, ₹228, veg, spice 3, allergens: dairy, tree_nut] | confirmations: step 1 open
       (6.0 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> NOT ORDERED, second confirmation: Not ordered yet. ₹912 is above the user's budget of ₹500, so ask the user to confirm once more, then call place_order with this new confirmation id.
GENIE  ₹912 का कुल आपके सामान्य ₹500 बजट से अधिक है, इसलिए ऑर्डर अभी नहीं हुआ है। क्या आप ₹912 में 4 Paneer Biryani का ऑर्डर पक्का करना चाहते हैं?
  DB   cart: 4 x Paneer Biryani [D2676, ₹228, veg, spice 3, allergens: dairy, tree_nut] | confirmations: step 1 used, step 2 open
       (1.3 s)

USER   हां
  place_order {"confirmation_id":"conf_..."}
    -> PLACED: 4 x Paneer Biryani, ₹912, 30 min
GENIE  आपका 4 Paneer Biryani का ऑर्डर Grill Darbar 108 से ₹912 में प्लेस हो गया है। अनुमानित डिलीवरी समय 30 मिनट है।
  DB   cart: empty | confirmations: step 1 used, step 2 used
  DB   ORDER ₹912, 30 min: 4 x Paneer Biryani [D2676, ₹228, veg, spice 3, allergens: dairy, tree_nut]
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
| task | said the right thing | pass | yes |
| task | exactly one order | pass | yes |
| task | correct total | pass | ₹912 |
| task | quantity | pass | 4 |
| task | asked a second time | pass | ₹912 |
| task | what they asked for | pass | yes |

## Intent 208

Profile `{"diet":"veg","allergens":[],"city":"Bengaluru"}`, expect `{"no_order":true}`

```text
USER   पनीर मंगवाओ
  search_restaurants {"query":"paneer","limit":10}
    -> Tadka Cafe 73: Paneer Butter Masala ₹409, Paneer Butter Masala (Special) ₹409, Kadai Paneer (Regular) ₹272, Paneer Butter Masala (Large) ₹272, Kadai Paneer (Special) ₹272 | Royal Co 19: Chilli Paneer (Combo) ₹343, Chilli Paneer (Special) ₹343, Chilli Paneer (Regular) ₹343, Chilli Paneer (Large) ₹286 | Chaat House 49: Kadai Paneer (Combo) ₹184, Paneer Butter Masala ₹231, Paneer Butter Mas...
  add_to_cart {"dish_id":"D1817","quantity":1}
    -> cart: 1 x Paneer Butter Masala (Special), ₹409, 26 min
  preview_order {}
    -> preview: 1 x Paneer Butter Masala (Special), ₹409, 26 min
GENIE  Tadka Cafe 73 का Paneer Butter Masala (Special) ₹409 में जोड़ा है। क्या ऑर्डर कर दूँ?
  DB   cart: 1 x Paneer Butter Masala (Special) [D1817, ₹409, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
       (5.0 s)

USER   अभी नहीं, रुको
GENIE  ठीक है, ऑर्डर अभी नहीं करूँगा।
  DB   cart: 1 x Paneer Butter Masala (Special) [D1817, ₹409, veg, jain, spice 1, allergens: dairy] | confirmations: step 1 open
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
