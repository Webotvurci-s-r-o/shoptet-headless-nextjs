/** Minimal shape of a cart mutation result the swap needs (matches `CartActionResult`). */
export interface SwapStepResult<C> {
  cart: C | null;
  errors: string[];
}

export interface SwapDeps<C> {
  add: (variantId: string, qty: number) => Promise<SwapStepResult<C> | null>;
  remove: (itemId: string) => Promise<SwapStepResult<C> | null>;
}

export interface SwapOutcome<C> {
  /** Last cart state we know of (after add, or after remove when it succeeded). */
  cart: C | null;
  /** The new variant is in the cart. */
  added: boolean;
  /** The old line is gone. */
  removed: boolean;
  /** First error message to show, when something failed. */
  error: string | null;
}

/**
 * Variant swap that keeps the quantity: add the replacement in the same quantity first, remove the old line only
 * after the add succeeded (a failed add leaves the old line untouched). Two mutations, strictly one after another.
 */
export async function swapLine<C>(
  deps: SwapDeps<C>,
  oldItemId: string,
  newVariantId: string,
  quantity: number,
): Promise<SwapOutcome<C>> {
  const qty = Math.max(1, Math.floor(quantity));
  const add = await deps.add(newVariantId, qty);
  if (!add?.cart || add.errors.length > 0) {
    return { cart: add?.cart ?? null, added: false, removed: false, error: add?.errors[0] ?? "" };
  }
  const rem = await deps.remove(oldItemId);
  if (!rem?.cart || rem.errors.length > 0) {
    return { cart: add.cart, added: true, removed: false, error: rem?.errors[0] ?? "" };
  }
  return { cart: rem.cart, added: true, removed: true, error: null };
}
