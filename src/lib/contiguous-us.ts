export type DeliveryAddress = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: "US";
};

/** Lower 48 states, plus the District of Columbia. Alaska and Hawaii are excluded. */
export const CONTIGUOUS_STATES: readonly (readonly [string, string])[] = [
  ["AL", "Alabama"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
];

const STATE_CODES = new Set(CONTIGUOUS_STATES.map(([code]) => code));

const STATE_NAMES = new Map<string, string>(
  [
    ...CONTIGUOUS_STATES,
    ["AK", "Alaska"],
    ["HI", "Hawaii"],
    ["PR", "Puerto Rico"],
    ["GU", "Guam"],
    ["VI", "Virgin Islands"],
    ["AS", "American Samoa"],
    ["MP", "Northern Mariana Islands"],
  ].map(([code, name]) => [name.toLowerCase(), code]),
);

const STATE_ALIASES = new Map<string, string>([
  ["washington dc", "DC"],
  ["washington, dc", "DC"],
]);

/** Orders that include an original painting, including a mixed cart. */
export const ORIGINAL_SHIPPING_AREA =
  "Orders with an original painting ship to the contiguous United States and Washington, DC.";

/** Print-only orders. Alaska and Hawaii use the same print shipping rates. */
export const PRINT_SHIPPING_AREA =
  "Prints ship to the contiguous United States, Washington, DC, Alaska, and Hawaii.";

export function shippingAreaMessage(includesOriginal: boolean) {
  return includesOriginal ? ORIGINAL_SHIPPING_AREA : PRINT_SHIPPING_AREA;
}

export function normalizeUsState(value: string) {
  const trimmed = value.trim().replace(/\./g, "").replace(/\s+/g, " ");
  if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase();
  const name = trimmed.toLowerCase();
  return STATE_ALIASES.get(name) ?? STATE_NAMES.get(name) ?? trimmed.toUpperCase();
}

/** ZIP prefixes for U.S. territories. American Samoa uses 96799, inside the Hawaii range. */
const TERRITORY_ZIP_PREFIXES = new Set(["006", "007", "008", "009", "969"]);
const ALASKA_ZIP_PREFIXES = new Set(["995", "996", "997", "998", "999"]);
const HAWAII_ZIP_PREFIXES = new Set(["967", "968"]);

function clean(value: string, max: number) {
  return value.trim().replace(/\s+/g, " ").slice(0, max);
}

function zipMatchesState(state: string, postalCode: string) {
  if (postalCode.startsWith("96799") || TERRITORY_ZIP_PREFIXES.has(postalCode.slice(0, 3))) {
    return false;
  }

  const prefix = postalCode.slice(0, 3);
  if (state === "AK") return ALASKA_ZIP_PREFIXES.has(prefix);
  if (state === "HI") return HAWAII_ZIP_PREFIXES.has(prefix);
  if (!STATE_CODES.has(state)) return false;
  return !ALASKA_ZIP_PREFIXES.has(prefix) && !HAWAII_ZIP_PREFIXES.has(prefix);
}

/**
 * Accept a Stripe delivery address for this order.
 * Print-only orders may use Alaska or Hawaii. An original, including a mixed cart, may not.
 */
export function validateDeliveryAddress(
  input: {
    name: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
  },
  includesOriginal: boolean,
): { ok: true; address: DeliveryAddress } | { ok: false; error: string } {
  const name = clean(input.name, 60);
  const line1 = clean(input.line1, 80);
  const line2 = clean(input.line2, 40);
  const city = clean(input.city, 40);
  const state = input.state.trim().toUpperCase();
  const postalCode = input.postalCode.trim();
  const stateAllowed =
    STATE_CODES.has(state) || (!includesOriginal && (state === "AK" || state === "HI"));

  if (!name) return { ok: false, error: "Enter the recipient name." };
  if (!line1) return { ok: false, error: "Enter a street address." };
  if (!city) return { ok: false, error: "Enter a city." };
  if (!stateAllowed) return { ok: false, error: shippingAreaMessage(includesOriginal) };
  if (!/^\d{5}(?:-\d{4})?$/.test(postalCode)) {
    return { ok: false, error: "Enter a 5-digit ZIP code." };
  }
  if (!zipMatchesState(state, postalCode)) {
    return { ok: false, error: shippingAreaMessage(includesOriginal) };
  }

  return {
    ok: true,
    address: {
      name,
      line1,
      line2,
      city,
      state,
      postalCode,
      country: "US",
    },
  };
}

export function validateContiguousAddress(input: {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
}) {
  return validateDeliveryAddress(input, true);
}
