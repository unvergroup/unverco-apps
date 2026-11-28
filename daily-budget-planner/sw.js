// Daily Budget Planner -> PaycheckPlan tasindi (28 Kasim 2026). Bu servis calisani eski 1.x onbellegini siler,
// kendini kaldirir ve acik sekmeleri yeni adrese tasir. Kullanici verisine (localStorage/IndexedDB) DOKUNMAZ.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return /^unverco-daily-budget-v1\./.test(k); }).map(function (k) { return caches.delete(k); }));
    await self.registration.unregister();
    var cs = await self.clients.matchAll({ type: "window" });
    cs.forEach(function (c) { c.navigate(new URL("../paycheckplan/", self.registration.scope).href); });
  })());
});
