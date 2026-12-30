// Sema gocleri. 2 (uygulama 1.1.0): urunlere marka / raf / konsinye alanlari ve "payouts" koleksiyonu. Sema yukseltildigi icin eski
// surum yeni yedegi / depoyu "newer_schema" ile reddeder (yeni alanlar sessizce kaybolmaz).
import { ITEM_ADDED_DEFAULTS } from "../../resell/logic/items.js";

export const MIGRATIONS = Object.freeze({
  2: (data) => ({
    ...data,
    ...(data.items ? { items: data.items.map((i) => ({ ...ITEM_ADDED_DEFAULTS, ...i })) } : {}),
    payouts: data.payouts ?? [],
  }),
});
