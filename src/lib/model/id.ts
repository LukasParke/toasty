/** Entity id generation with SSR-safe fallback (crypto.randomUUID is browser/node 19+). */
let counter = 0;

export function newId(prefix = ""): string {
  counter += 1;
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return prefix + crypto.randomUUID();
  }
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}${Date.now().toString(36)}-${counter.toString(36)}-${rand}`;
}
