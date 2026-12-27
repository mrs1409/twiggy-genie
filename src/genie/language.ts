export type Language = "English" | "Hinglish" | "Hindi in Devanagari letters";

// Common Hindi words that mean nothing in English and are not in any dish or restaurant
// name. "do", "main", "to" and "se" are left out for that reason.
const HINDI_WORDS = new Set(
  `aaj aap aapka abhi accha acha achha andar aur batao bhej bhejo bhi bhook bhookh bilkul bina chahiye char dena dikhao doodh ek
   gaya haan haanji hai hain hamesha hoon hun jaldi kab kaise kar karna kardo karo kaunsa ke khana khata khati khilao kitna kitne
   koi kuch kya kyun lagi lao liye logon mangao mangwa mangwana mangwao meetha mein mera meri mujhe nahi nahin paanch pehla pehle
   phir raha rahi rakho roko ruko sab sabse sasta teekha teekhi teen theek thik thoda wahi wala wale wali woh wohi yaar yeh zyada`.split(/\s+/),
);

// Decided in code, because the model answered some English messages in Hinglish when it
// had to decide for itself, and some Hinglish ones in English.
export function languageOf(message: string): Language {
  if (/[\u0900-\u097F]/.test(message)) return "Hindi in Devanagari letters";
  const words = message.toLowerCase().split(/[^a-z]+/);
  return words.some((word) => HINDI_WORDS.has(word)) ? "Hinglish" : "English";
}

// "do" and "दो" mean both "two" and "give", and the model often mixed them up. Code
// decides the two clear cases: in front of a food it is 2 ("do dosa bhej do"), right after
// a food, at the end, it is "give" ("dosa do" is one dosa). After a verb, a yes or a no,
// or in English ("do you have"), it says nothing.
const NOT_A_FOOD = /^(bhej|kar|mangwa|mangva|de|dila|भेज|कर|मंगवा|दे|haan|han|yes|nahi|nahin|no|हाँ|हां|नहीं|you|i|we|to|can|jagah|quantity)$/;
const POLITE = /^(na|ji|please|pls|yaar|bhai|ना|जी|प्लीज़)$/;
const isDo = (word?: string) => word === "do" || word === "दो";

export function quantityFromDo(message: string): 1 | 2 | null {
  const words = message.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  while (POLITE.test(words.at(-1) ?? "")) words.pop();
  if (words.length < 2) return null;
  if (isDo(words[0])) return languageOf(message) === "English" ? null : 2;
  const otherNumber = /\d|\b(teen|char|chaar|paanch|two|three|four|five)\b|तीन|चार|पाँच|पांच/i.test(message);
  return isDo(words.at(-1)) && !NOT_A_FOOD.test(words.at(-2)!) && words.filter(isDo).length === 1 && !otherNumber ? 1 : null;
}
