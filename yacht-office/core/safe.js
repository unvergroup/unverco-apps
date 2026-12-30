// Hata -> kullaniciya gosterilecek sozluk anahtari; cift gonderim korumasi.

const BY_CODE = {
  not_found: "error.not_found",
  no_storage: "storage.error",
  newer_schema: "backup.error.newer_schema",
  invalid_file: "backup.error.invalid_file",
  wrong_app: "backup.error.wrong_app",
  checksum: "backup.error.checksum",
  bad_data: "backup.error.invalid_file",
  bad_name: "backup.error.invalid_file",
  backup_cancelled: "backup.error.cancelled",
};

export function errorKey(e) {
  if (e && (e.name === "QuotaExceededError" || e.code === 22 || e.name === "NS_ERROR_DOM_QUOTA_REACHED")) return "error.quota";
  if (e && typeof e.code === "string" && BY_CODE[e.code]) return BY_CODE[e.code];
  return "error.generic";
}

// Onceki cagri bitmeden gelen cagrilari yok sayar (cift tikla gonder).
export function singleFlight(fn) {
  let busy = false;
  return async (...args) => {
    if (busy) return undefined;
    busy = true;
    try {
      return await fn(...args);
    } finally {
      busy = false;
    }
  };
}
