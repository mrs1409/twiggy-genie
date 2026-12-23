import type { Profile } from "./types";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = [
  ["veg", "Vegetarian"],
  ["jain", "Jain"],
  ["eggetarian", "Eggetarian"],
  ["nonveg", "Non-vegetarian"],
];

// What /api/me and sign-up accept. The server checks it and knows other names for allergens.
export function profileFrom(form: FormData): Omit<Profile, "email"> {
  const field = (name: string) => String(form.get(name) ?? "").trim();
  return {
    address: field("address") || `City centre, ${field("city")}`,
    city: field("city"),
    diet: field("diet"),
    allergens: field("allergens").split(",").map((a) => a.trim()).filter(Boolean),
    budget: field("budget") ? Number(field("budget")) : null,
  };
}

// Used at sign-up, where it starts empty, and on the profile screen.
export function ProfileFields({ profile }: { profile?: Profile }) {
  return (
    <>
      <label>
        City
        <select
          name="city"
          defaultValue={profile?.city}
          onChange={(event) => {
            // An address in the old city would be wrong in the new one.
            const address = event.target.form?.elements.namedItem("address") as HTMLInputElement;
            address.value = "";
          }}
        >
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>
      <label>
        Delivery address
        <input name="address" defaultValue={profile?.address} maxLength={200} autoComplete="street-address" placeholder="City centre, if left empty" />
      </label>
      <label>
        Diet
        <select name="diet" defaultValue={profile?.diet}>
          {DIETS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Allergens, separated by commas
        <input name="allergens" defaultValue={profile?.allergens.join(", ")} placeholder="peanut, dairy" />
      </label>
      <label>
        Usual budget in ₹ (optional)
        <input name="budget" type="number" min={1} step={1} defaultValue={profile?.budget ?? undefined} />
      </label>
    </>
  );
}
