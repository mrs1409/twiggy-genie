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
