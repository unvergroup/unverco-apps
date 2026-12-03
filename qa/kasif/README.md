# Kaşif — model tabanlı keşif testi

Kaşif, bir UNVERCO uygulamasını **gerçek bir kullanıcı gibi** gezer: menüye tıklar, düğmelere basar, alanlara tuhaf değerler yazar, form doldurup kaydeder, geri/ileri gider, adresi elle değiştirir, sayfayı yeniler, pencere genişliğini ve dili değiştirir. Hareketler rastgeledir ama **tohumla tekrarlanabilir**: aynı tohum aynı diziyi üretir. Her adımdan sonra on değişmez kuralı denetler. Bir kural bozulunca diziyi **en kısa hâline indirir** (fast-check küçültmesi), bir kez daha aynen oynatıp ekran görüntüsü alır ve Türkçe raporlar.

Amaç: "her özelliği tek başına, mutlu yoldan" sınayan testlerin kaçırdığı **kesişim hatalarını** bulmak (ör. onay penceresi açıkken başka ekrana geçmek, Fransızca + 1280 px + dolu tablo).

Araç **düzeltmez** ve çözüm önermez; yalnız bulguyu ve yeniden üretme tarifini yazar.

## Kurulum (bir kez)

```
cd araclar/kasif && npm ci
```

Tarayıcı indirmez: makinedeki `/opt/pw-browsers` altındaki en yeni `chromium_headless_shell-*` (yoksa `chromium-*`) kullanılır. Başka yer için `KASIF_CHROMIUM=/yol/chrome` ya da `PLAYWRIGHT_BROWSERS_PATH`.

## Çalıştırma

Tarayıcı açan her komut sıraya girer (makinede 2 çekirdek var):

```
bash araclar/sirali.sh node araclar/kasif/kasif.mjs --dist urunler/autolog/dist-web --cikti /tmp/kasif-autolog
```

| Seçenek | Varsayılan | Anlamı |
|---|---|---|
| `--dist` | (zorunlu) | `index.html` içeren derlenmiş klasör |
| `--diller` | `en,de,fr,es,zh,tr` | Başlangıç dili bunlardan seçilir; "dili değiştir" komutu da bunlar arasında gezer |
| `--genislikler` | `360,768,1024,1280` | Pencere genişlikleri (yükseklik 800) |
| `--temalar` | `light,dark` | `prefers-color-scheme` |
| `--kosu` | `200` | Keşif koşusu (küçültme koşuları ayrıca sayılır) |
| `--adim` | `25` | Bir koşudaki en çok adım |
| `--tohum` | `42` | Tohum. Tohumu "temiz çıkana kadar" değiştirmek yasaktır |
| `--paralel` | `2` | Aynı anda koşan tarayıcı bağlamı. Her işçinin tohum dizisi sabittir; bulunan imzalar paylaşılır. Tam belirlenimci akış için `1` |
| `--sure` | `9` | Keşfin dakika sınırı (aşılırsa kalan koşular yapılmaz, raporda görünür) |
| `--cikti` | `./kasif-cikti` | Raporun yazıldığı tek klasör |
| `--yapilandirma` | — | JSON ayar dosyası, örnek: `kasif.ornek.json` |

Çıkış kodu: **0** bulgu yok · **1** bulgu var · **2** kullanım hatası · **3** araç hatası.

Süre (2 çekirdekli makine, 2 paralel işçi): varsayılan ayarla 200 koşu ≈ 3 300–3 500 adım + ~200–300 küçültme koşusu, 5,5–6 dk (ölçüm 3 Aralık 2026: AutoLog 1.1.0 358 sn, AutoLog 1.1.1 329 sn, PayLog 1.1.0 ~370 sn).

### Çıktı

- `<cikti>/bulgular.md` — Türkçe rapor: her bulgu için değişmez, ortam (dil, genişlik, tema), en kısa dizi adım adım, ölçüm (DOM kutuları, oranlar), ekran görüntüsü, tekrar komutu; sonda koşu/adım/süre ve değişmez başına sayaç tablosu.
- `<cikti>/bulgular.json` — aynı bilgi, makine için; komut listesi, tohum ve fast-check yolu dahil.
- `<cikti>/ekran/bulgu-N.png` — hatanın anı; ölçülen öğe pembe çerçeveyle işaretli.

### Bulguyu yeniden üretmek

```
node araclar/kasif/kasif.mjs --tekrar <cikti>/bulgular.json --bulgu 2 --cikti /tmp/kasif-tekrar
```

Kayıtlı en kısa diziyi aynen oynatır, her adımı ve adımda görülen ihlalleri yazar, `TEKRARLANDI` / `TEKRARLANMADI` der. Düzeltmeden sonra aynı komut `TEKRARLANMADI` demelidir (çıkış kodu 0).

fast-check yoluyla da tekrar edilebilir (raporda `fcKomutu`): `--tohum S --yol P --komut-yolu R --hedef "imza"`.

## Komutlar (kullanıcı hareketleri)

Hepsi uygulamadan bağımsızdır, hedefler o anki DOM'dan bulunur; bir pencere (`dialog:modal`) açıksa yalnız onun içindekiler seçilebilir (kullanıcı da arkaya tıklayamaz).

| Komut | Ne yapar |
|---|---|
| Menü bağlantısına tıkla | `nav a`, `[role=navigation] a`, `[role=tab]` |
| Düğmeye tıkla | Görünür, etkin her düğme — tehlikeli olsa da (veri test verisidir). Dış bağlantı, `target=_blank`, `download` hariç |
| Yeni kayıt ekle | Ekranın birincil düğmesi (`primary`/`add`/`new`) → açılan formu doldur → kaydet |
| Formu doldur ve kaydet | Açık pencere ya da sayfadaki form: zorunlu alanlar ya da tüm alanlar türüne uygun değerle (`inputmode` dikkate alınır), sonra gönder |
| Alana yaz | Boş, `a`, "Family sedan with a rather long display name", `-5`, `0.5`, `12.75`, `99999999999`, geçmiş/gelecek/artık yıl tarihi |
| Listeden seç | Dil seçici dışındaki `select` |
| Escape, geri, ileri | Geri/ileri yalnız uygulamanın kendi geçmişinde |
| Rotayı değiştir | `location.hash` menü bağlantılarından toplanan başka bir rotaya |
| Yenile | Önce/sonra veri karşılaştırmasıyla |
| Genişlik değiştir | Ayardaki genişlikler arasında |
| Dili değiştir | `#lang-select` ya da `en`+`tr` seçenekli `select` |

Tarayıcı bağlamı mobil değildir (dokunmatik yok), `reducedMotion: reduce`, service worker kapalı. Kaydırma çubukları **gizlenmez** (Chromium'un `--hide-scrollbars` varsayılanı kaldırılır): Windows masaüstündeki gibi ~15 px yer kaplarlar. AutoLog 1.1.0'daki fr/1280 "Supprimer" kesilmesi ancak böyle görünür (gizli çubukla düğme kartın kenarına 3 px kala biter).

İnsan temposu: son 850 ms içinde 30 px'ten yakın bir noktaya tıklandıysa beklenir (uygulamaların çift tıklama koruması bu aralıktaki ikinci tıklamayı bilerek yutar). Form açıldıktan sonra yazmadan önce 250 ms beklenir. Her adımdan sonra DOM 25 ms sakinleşene ve bekleyen IndexedDB işlemi kalmayana kadar beklenir.

## Değişmezler

| # | Kural | İmza (aynı imza bir kez raporlanır) |
|---|---|---|
| 1 | Açık `<dialog>` ≤ 1; rota değişince (menü, adres, geri/ileri) açık pencere 0 (boş adres `#` ile varsayılan ekranın adresi aynı ekran sayılır: etkin menü bağlantısına bakılır); kapalı ama DOM'da kalan "yetim" pencere yok (sayfanın kendi HTML'indeki statik pencereler hariç) | tür |
| 2 | `pageerror` ve `console.error` yok (engellenen dış isteğin ağ hatası hariç) | ileti |
| 3 | Yatay taşma yok: `scrollWidth ≤ clientWidth + 1`; taşan en derin 3 öğe ölçülür | rota |
| 4 | Her görünür `button`/`a.btn`/`input`/`select`: kırpan atalar ve ekranla kesişen görünür kısmı ≥ %90 (kesik); yatay kaydırmalı kabın içindeyse ilk görünümde ≥ %90 görünür (kaydırma arkasında); en yakın kabının (`section`, `article`, `dialog`, `.card`, `[class*=card]`, `.panel`, `.sheet`) sol/sağ sınırı içinde | rota + kırpan (ya da taşılan) kap |
| 5 | Metinli düğme tek satır (satır sayısı metin kutularından ölçülür; `hyphens:auto` ise "hecelenmiş") ve yüksekliği ≤ 48 px | rota + tür |
| 6 | Görünür metinde `NaN`, `undefined`, `null` (de hariç: Almanca sözcük), `Invalid Date`, `[object Object]` yok | rota + sözcük |
| 7 | Dil `en` ise görünür metinde `ğüşıöçĞÜŞİÖÇ` yok (başka `lang` öznitelikli öğe ve kullanıcının yazdığı değerler hariç). `tr`/`zh` ise İngilizce sözcük listesiyle birebir eşleşen düğme yok; `de`/`fr`/`es` için daha dar bir liste | dil + metin |
| 8 | Yenileme sonrası her IndexedDB deposunun kayıt sayısı, `<html lang>` ve localStorage anahtarları korunur | tür |
| 9 | Metin kontrastı ≥ 4.5:1 (WCAG AA; ≥ 24 px ya da ≥ 18.66 px kalın metinde 3:1). Her adımda en çok 40 öğe, adım adım dönen örneklem; zemin ata zincirinden harmanlanır, opaklık çarpılır | tema + öğe |
| 10 | Uygulama dışarıya istek atmaz: 127.0.0.1 dışındaki her istek engellenir ve bulgu olur (`izinliDisAdresler` ile Şef'in yazılı kararıyla açılabilir) | sunucu |

## Güvenlik

- Uygulama yalnız `127.0.0.1` üzerinde rastgele bir portta, yalnız `--dist` klasöründen sunulur (klasör dışına çıkan yol 403).
- Dış istekler `route` ile engellenir ve sayılır; açılan yeni sekmeler kapatılır; indirmeler kabul edilmez; `window.print` etkisizdir; service worker engellenir.
- Dosya sistemine yalnız `--cikti` altına yazılır.

## Sınırlar

- Yalnız Chromium (headless shell). Firefox/WebKit ve gerçek telefon için Telefon Test Ajanı ve e2e testleri gerekir.
- Kontrast, DOM ata zincirinden hesaplanır: konumlandırılmış (absolute) öğenin altındaki gerçek zemin, degrade ya da görsel zemin ölçülemez (degradeli öğe atlanır).
- Satır sayısı ve kap sınırı ölçümü "kart" sınıf adlarına dayanır; kart gibi görünen ama bu sınıfları taşımayan kaplar için yalnız kırpılma ve yatay taşma denetlenir.
- Anlam hataları (ör. süresi geçmiş kayıt varken "her şey güncel" demek) genel değişmezle yakalanamaz; bunlar ürüne özgü testle ya da elle turla bulunur.
- Küçültme bir bulgu için en çok 60 deneme / 60 sn sürer; ardından "atlandı" adımları çıkarılıp dizi yeniden oynatılır, hata yine çıkarsa kısa dizi raporlanır; uzun dizilerde sonuç "en kısa" değil "kısaltılmış" olabilir.
- Bazı hatalar yalnız belirli veriyle çıkar (ör. dolu tablo + uzun metin); rastgele gezinti bunlara her zaman ulaşamaz. Varsayılan ayarla bulunamayan bilinen bir hata için koşu sayısı artırılabilir (süre sınırı içinde), tohum seçilemez.

## Lisanslar

- [fast-check](https://github.com/dubzzz/fast-check) — MIT
- [Playwright](https://github.com/microsoft/playwright) (`@playwright/test`) — Apache-2.0

Paketler `node_modules/` altına iner ve depoya girmez (`.gitignore`).
