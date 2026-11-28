type Store = Pick<Storage, "getItem" | "setItem">;

/** True only the first time `key` is claimed in this store. Blocked or missing storage claims nothing. */
export function claimOnce(store: Store | null, key: string): boolean {
  try {
    if (!store || store.getItem(key)) return false;
    store.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
}
