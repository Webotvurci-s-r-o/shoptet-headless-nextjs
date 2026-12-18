/** Keep payments that have at least one offered shipping method (or no shipping restriction at all). */
export function offeredPayments<T extends { guid: string }>(
  payments: readonly T[],
  offeredShippingGuids: ReadonlySet<string>,
  onlyWith: Readonly<Record<string, readonly string[]>>,
): T[] {
  return payments.filter((p) => {
    const allowed = onlyWith[p.guid];
    return !allowed || allowed.some((g) => offeredShippingGuids.has(g));
  });
}

/** Keep only shipping methods we have an entry for (REST cache may still list a method hidden since). */
export function knownShipping<T extends { guid: string }>(methods: readonly T[], knownGuids: ReadonlySet<string>): T[] {
  return methods.filter((m) => knownGuids.has(m.guid));
}
