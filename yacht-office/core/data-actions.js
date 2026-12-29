// Yedek al / geri yukle / hepsini sil: ayarlar ekrani ve modullerin ortak eylemleri.
// Her eylem hatayi kendisi yakalar ve kullaniciya anlasilir bildirim gosterir (ctx.fail).
import { backupFileName, exportBackupText, parseBackup, restoreBackup } from "./backup.js";
import { downloadText, pickTextFile } from "./files.js";
import { confirmDialog } from "./ui.js";

/** Geri yuklemeden once mevcut verinin yedegi. Kullanici paylasimi kapatirsa geri yukleme durur: veri yedeksiz silinmez. */
export const safetyBackup = (ctx, save = downloadText) => async (text) => {
  if ((await save(backupFileName(ctx.config.appId, new Date(), "auto-backup"), text)) === "cancelled") {
    throw Object.assign(new Error("backup_cancelled"), { code: "backup_cancelled" });
  }
};

export async function backupNow(ctx) {
  try {
    const text = await exportBackupText(ctx.store, { appId: ctx.config.appId });
    const how = await downloadText(backupFileName(ctx.config.appId), text);
    if (how === "cancelled") ctx.notify(ctx.i18n.t("backup.cancelled"), "info");
    else ctx.notify(ctx.i18n.t(how === "shared" ? "backup.shared" : "backup.done"), "success");
  } catch (e) {
    ctx.fail(e);
  }
}

export async function restoreNow(ctx) {
  const { t } = ctx.i18n;
  try {
    const file = await pickTextFile();
    if (!file) return;
    // Once dosyayi dogrula (bicim, uygulama, surum, toplam, koleksiyon adi, kayitlar); bozuksa onay sorma.
    parseBackup(file.text, { appId: ctx.config.appId, schemaVersion: ctx.store.schemaVersion });
    const { confirmed, checked } = await confirmDialog({
      title: t("backup.restoreTitle"),
      message: t("backup.restoreText"),
      confirmLabel: t("backup.restoreButton"),
      cancelLabel: t("common.cancel"),
      danger: true,
      checkbox: { label: t("backup.autoBackup"), checked: true },
    });
    if (!confirmed) return;
    const { records } = await restoreBackup({
      store: ctx.store,
      text: file.text,
      appId: ctx.config.appId,
      beforeReplace: checked
        ? safetyBackup(ctx)
        : undefined,
    });
    ctx.notify(t("backup.restored", { records }), "success");
    ctx.refresh();
  } catch (e) {
    ctx.fail(e);
  }
}

export async function deleteAllNow(ctx) {
  const { t } = ctx.i18n;
  try {
    const { confirmed } = await confirmDialog({
      title: t("settings.deleteTitle"),
      message: t("settings.deleteText"),
      confirmLabel: t("common.delete"),
      cancelLabel: t("common.cancel"),
      danger: true,
    });
    if (!confirmed) return;
    await ctx.store.clearAll();
    ctx.notify(t("settings.deleted"), "success");
    ctx.refresh();
  } catch (e) {
    ctx.fail(e);
  }
}
