export const inFrame = (win = globalThis.window) => { try { return win.top !== win.self; } catch { return true; } };
