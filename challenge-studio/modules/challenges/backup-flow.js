export async function runBackup(env, { includePhotos }) {
  const { model, t, confirm, download, toast, fail, refresh } = env;
  try {
    let b = await model.makeBackup({ includePhotos });
    if (b.tooLarge) {
      if (!(await confirm({ title: t("backup.bigTitle"), message: t("backup.bigBody"), confirmLabel: t("backup.withoutPhotos"), danger: false }))) return;
      b = await model.makeBackup({ includePhotos: false });
      if (b.tooLarge) { toast(t("backup.err.too_large"), { kind: "error" }); return; }
    }
    download(b.filename, b.text);
    await model.markBackedUp();
    toast(t("backup.saved", { file: b.filename }), { kind: "success" });
    refresh();
  } catch (e) { fail(e); }
}

export async function runBackupOver(env, opts, { closeAll, reopen }) {
  let away = false;
  await runBackup({ ...env, confirm: (o) => { away = closeAll() > 0; return env.confirm(o); } }, opts);
  if (away) reopen();
}

export function restoreToasts(t, r) {
  const out = [[t("backup.restored", { n: r.records }), "success"]];
  const dropped = r.report?.dropped ?? 0;
  if (dropped > 0) out.push([t("backup.dropped", { n: dropped }), "warn"]);
  return out;
}
