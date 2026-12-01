export const SCREENS = Object.freeze(["today", "library", "c", "t", "photos", "share", "settings"]);

export function parseRoute(hash, fallback = "today") {
  const parts = String(hash ?? "").replace(/^#\/?/, "").split("/");
  const name = parts[0] ?? "";
  if (!SCREENS.includes(name)) return { name: fallback, param: undefined };
  let param = parts[1] || undefined;
  if (name !== "c" && name !== "t") param = undefined;
  else if (param && !/^[A-Za-z0-9_-]{1,64}$/.test(param)) param = undefined;
  return { name, param };
}
export const keyOf = (r) => `${r.name}/${r.param ?? ""}`;
