// Yedek al / geri yukle / hepsini sil: ayarlar ekrani ve modullerin ortak eylemleri.
// Her eylem hatayi kendisi yakalar ve kullaniciya anlasilir bildirim gosterir (ctx.fail).
import { backupFileName, exportBackupText, parseBackup, restoreBackup } from "./backup.js";
import { downloadText, pickTextFile } from "./files.js";
import { confirmDialog } from "./ui.js";
import { LAB_SCHEMA } from "./lab-schema.js";

export async function backupNow(ctx) {
  try {
    const text = await exportBackupText(ctx.store, { appId: ctx.config.appId });
    downloadText(backupFileName(ctx.config.appId), text);
    if (ctx.markBackup) await ctx.markBackup();
    ctx.notify(ctx.i18n.t("backup.done"), "success");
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
    parseBackup(file.text, { appId: ctx.config.appId, schemaVersion: ctx.store.schemaVersion, schema: LAB_SCHEMA });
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
      schema: LAB_SCHEMA,
      beforeReplace: checked
        ? (text) => downloadText(backupFileName(ctx.config.appId, new Date(), "auto-backup"), text)
        : undefined,
    });
    if (ctx.markBackup) await ctx.markBackup();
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
