
export function openedFromFile(loc = globalThis.location) {
  return Boolean(loc) && loc.protocol === "file:";
}

export const FILE_NOTES = Object.freeze({ "settings.privacy": "settings.privacyFile" });
