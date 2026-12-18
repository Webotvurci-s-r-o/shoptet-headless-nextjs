/**
 * Which products each empty state shows in its dark case. Different `prefer`/`skip` per place,
 * so the cart, the 404 and the empty search never repeat the same three items.
 */
export const NOT_FOUND_TIPS = { prefer: "featured", skip: 0 } as const;
export const CART_TIPS = { prefer: "fresh", skip: 2 } as const;
export const SEARCH_TIPS = { prefer: "fresh", skip: 0 } as const;
