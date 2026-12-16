

export function updateNotice(r, t, version) {
  const key = r.kind === "latest" ? "upd.latest" : r.kind === "offline" ? "upd.offline" : r.kind === "error" ? "upd.error" : r.kind === "available" ? "upd.fileAvailable" : "upd.swReady";
  const out = { message: t(key, { v: r.version ?? version }), kind: r.kind === "error" ? "warn" : "info" };
  if (r.kind === "sw-available") out.action = { id: "toast-reload", label: t("upd.reloadNow"), onClick: () => r.apply() };
  return out;
}
