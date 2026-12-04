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

Çıkış kodu: **0** bulgu yok (uyarı olabilir) · **1** bulgu var · **2** kullanım hatası · **3** araç hatası.

Süre (2 çekirdekli makine, 2 paralel işçi): varsayılan ayarla 200 koşu ≈ 3 300–3 500 adım + ~200–300 küçültme koşusu, 5,5–6 dk (ölçüm 3 Aralık 2026: AutoLog 1.1.0 358 sn, AutoLog 1.1.1 329 sn, PayLog 1.1.0 ~370 sn).

### Çıktı

- `<cikti>/bulgular.md` — Türkçe rapor: her bulgu için değişmez, ortam (dil, genişlik, tema), en kısa dizi adım adım, ölçüm (DOM kutuları, oranlar), ekran görüntüsü, tekrar komutu; sonda koşu/adım/süre ve değişmez başına sayaç tablosu.
- `<cikti>/bulgular.json` — aynı bilgi, makine için; komut listesi, tohum ve fast-check yolu dahil. `ozet.uyari` ve `uyarilar[]`: ürün hatası olmayan, Kaşif'in o koşuda ölçemediği durumlar (bkz. "Açılış dili").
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
| Dili değiştir | `#lang-select` ya da `en`+`tr` seçenekli `select` (seçenek değeri `de` ya da `de-DE` biçiminde olabilir) |

### Açılış dili

Her koşu bir hedef dille başlar (tarayıcı dili de o dile ayarlanır). Dil seçici ana ekranda varsa orada seçilir. Yoksa ve `<html lang>` hedef dil değilse Kaşif seçiciyi arar: önce adı ayar ekranına benzeyen menü rotaları (`#/settings` …) ve sekmeler ("Settings", "Einstellungen", "Ayarlar" …), sonra diğer menü rotaları. Bulursa hedef dili seçer ve uygulamayı **temiz bir sekmede yeniden açar** (kullanıcı dili önceden seçmiş gibi; depolama korunur, geçmiş temiz). Bu, komut sayılmaz; günlükte "Uygulamayı aç" satırına yazılır.

Bir adımda `<html lang>` hâlâ hedef dille uyuşmuyorsa (seçici yok, dil kaydedilmiyor, sihirbaz tarayıcı dilini almıyor …) o adımda **dile bağlı denetimler atlanır** (çevrilmemiş düğme, İngilizcede Türkçe harf) ve hedef dil başına **tek bir `dil-ayarlanamadi` uyarısı** yazılır (kaç koşu / adımda görüldüğüyle). Uyarı bulgu değildir: küçültülmez, çıkış kodunu 1 yapmaz, raporda "Uyarılar" bölümünde ve `ozet.uyari` sayısında görünür. 1.0'da bu durum her İngilizce düğme için ayrı "çevrilmemiş düğme" yanlış alarmı üretiyordu (wedding-guest-list: 41 bulgunun 40'ı).

Dil seçici arkada kaldığında (modal pencere açıkken) "Dili değiştir" değeri programla atar ve `input`/`change` olaylarını tetikler; kullanıcı tıklayamazdı, ama uygulamanın dil değişimi dinleyicisini sınar.

Tarayıcı bağlamı mobil değildir (dokunmatik yok), `reducedMotion: reduce`, service worker kapalı. Kaydırma çubukları **gizlenmez** (Chromium'un `--hide-scrollbars` varsayılanı kaldırılır): Windows masaüstündeki gibi ~15 px yer kaplarlar. AutoLog 1.1.0'daki fr/1280 "Supprimer" kesilmesi ancak böyle görünür (gizli çubukla düğme kartın kenarına 3 px kala biter).

İnsan temposu: son 850 ms içinde 30 px'ten yakın bir noktaya tıklandıysa beklenir (uygulamaların çift tıklama koruması bu aralıktaki ikinci tıklamayı bilerek yutar). Form açıldıktan sonra yazmadan önce 250 ms beklenir. Her adımdan sonra DOM 25 ms sakinleşene ve bekleyen IndexedDB işlemi kalmayana kadar beklenir.

## Değişmezler

| # | Kural | İmza (aynı imza bir kez raporlanır) |
|---|---|---|
| 1 | Açık `<dialog>` ≤ 1; rota değişince (menü, adres, geri/ileri) açık pencere 0 (boş adres `#` ile varsayılan ekranın adresi aynı ekran sayılır: etkin menü bağlantısına bakılır); kapalı ama DOM'da kalan "yetim" pencere yok (sayfanın kendi HTML'indeki statik pencereler hariç) | tür |
| 2 | `pageerror` ve `console.error` yok (engellenen dış isteğin ağ hatası hariç) | ileti |
| 3 | Yatay taşma yok: `scrollWidth ≤ clientWidth + 1`; taşan en derin 3 öğe ölçülür | rota |
| 4 | Her görünür `button`/`a.btn`/`input`/`select`: kırpan atalar ve ekranla kesişen görünür kısmı ≥ %90 (kesik); yatay kaydırmalı kabın içindeyse ilk görünümde ≥ %90 görünür (kaydırma arkasında); en yakın kabının (`section`, `article`, `dialog`, `.card`, `[class*=card]`, `.panel`, `.sheet`) sol/sağ sınırı içinde | rota + kırpan (ya da taşılan) kap |
| 5 | Metinli düğme tek satır (satır sayısı metin kutularından ölçülür; `hyphens:auto` ise "hecelenmiş") ve yüksekliği ≤ 48 px. **Kapsam dışı (tasarım gereği çok satırlı):** innerText'inde harf/rakam içeren ≥ 2 satır olan (ad / tarih / tutar), dikey dizilmiş ≥ 2 blok alt öğesi olan (simge üstte etiket altta), alt öğeli ve yüksekliği ≥ 2 × (satır + dolgu + kenar) olup metni yüksekliğinin yarısından azını kaplayan (büyük kutucuk) ve bağlantı görünümlü (zemin yok, kenar yok, yatay dolgu ≤ 4 px) düğmeler. Tek metinli düğme ve simge + etiket yan yana duran düğme kuralda kalır | rota + tür |
| 6 | Görünür metinde `NaN`, `undefined`, `Invalid Date`, `[object Object]` yok (her yerde). `null` yalnız kısa metinde (metin düğümü ≤ 120 karakter) ve lisans/kod bölümü (`pre`, `code`, `*licen*` sınıf/kimlik) dışında aranır; uzun düz yazıda ("null and void") ve `de`'de (Almanca sözcük) aranmaz | rota + sözcük |
| 7 | Yalnız `<html lang>` hedef dille uyuşuyorsa (yoksa uyarı, bkz. "Açılış dili"). Dil `en` ise: Türkçeye özgü harf (`ı İ ş Ş ğ Ğ`) yok; `ü ö ç` yalnız aynı metinde Türkçeye özgü harf de varsa ya da metin uygulamanın `locales/` altındaki (en, zh dışı) bir çeviri değeriyle birebir / `{param}` kalıbıyla eşleşiyorsa sızıntıdır (başka dilde girilmiş kullanıcı / örnek verisi sayılmaz). **Açık `dialog[open]` içeriği de taranır; dil değiştirildikten sonra açık kalan pencerenin içeriği değişmediyse "açık-pencere-eski-dilde" bulgusu.** Dillerin kendi adları ("Français", "Türkçe" …) ve kullanıcının yazdığı değerler, başka `lang` öznitelikli öğeler hariç. `tr`/`zh` ise İngilizce sözcük listesiyle birebir eşleşen düğme yok; `de`/`fr`/`es` için daha dar bir liste | dil + metin |
| 8 | Yenileme sonrası her IndexedDB deposunun kayıt sayısı, `<html lang>` ve localStorage anahtarları korunur | tür |
| 9 | Metin kontrastı ≥ 4.5:1, ölçümden önce biten animasyon/geçişler en çok 1 sn beklenir (WCAG AA; ≥ 24 px ya da ≥ 18.66 px kalın metinde 3:1). Her adımda en çok 40 öğe, adım adım dönen örneklem; zemin ata zincirinden harmanlanır, opaklık çarpılır | tema + öğe |
| 10 | Uygulama dışarıya istek atmaz: 127.0.0.1 dışındaki her istek engellenir ve bulgu olur (`izinliDisAdresler` ile Şef'in yazılı kararıyla açılabilir; host adı ya da glob deseni, varsayılan yalnız `https://unvergroup.github.io/unverco-apps/*/version.json`) | sunucu |

## Değişiklik notu

**1.2.0 (4 Aralık 2026)**
- Dil değişince açık kalan pencere (Bakery 1.1.1 elle turu) artık yakalanır: değişmez 7 açık pencere içeriğini tarar; "Dili değiştir" komutu modal pencere açıkken de seçilebilir (seçici arkada ise değer programla atanır); pencere metni değişmediyse `acik-pencere-eski-dilde` bulgusu.
- `izinliDisAdresler` host adının yanında glob deseni kabul eder. Varsayılan listede yalnız `https://unvergroup.github.io/unverco-apps/*/version.json` var (uygulamanın "Check for updates" okuması). `*` tek yol parçasını eşler; sorgu (`?t=1`) ve `#` yok sayılır. `--yapilandirma` dosyasındaki girdiler varsayılana eklenir (onu silmez).
- `position: fixed` öğeler atalarının `overflow` kırpmasıyla "kesik-denetim" sayılmaz; ekran dışına taşan fixed öğe hâlâ bulgu. `sticky` muaf değildir (overflow'lu ata onu gerçekten kırpar).
- Kontrast (ve diğer ölçümler) `document.getAnimations()` bitince yapılır (en çok 1 sn; sonsuz animasyon beklenmez).

## Öz-test

```
bash araclar/sirali.sh node --test araclar/kasif/test/
```

`test/kasif.test.mjs` her kural için hem "yakalar" hem "yakalamaz" durumunu sabit HTML ile sınar (yaklaşık 10 sn): çok satırlı kart düğmeleri ↔ tek metinli 2 satır düğme; dil adları ↔ Türkçe metin; lisans/uzun yazıda `null` ↔ kısa öğede `null`, NaN; kullanıcı verisi ↔ çeviri dosyası değeri; dil seçicisi yalnız ayar sekmesinde / yalnız `#/settings` rotasında / hiç olmayan sabit uygulamalar (`test/sabit/`) ve komut satırından uyarı → çıkış kodu 0. Kaşif'te bir kural değişince önce öz-test güncellenir.

## Güvenlik

- Uygulama yalnız `127.0.0.1` üzerinde rastgele bir portta, yalnız `--dist` klasöründen sunulur (klasör dışına çıkan yol 403).
- Dış istekler `route` ile engellenir ve sayılır; açılan yeni sekmeler kapatılır; indirmeler kabul edilmez; `window.print` etkisizdir; service worker engellenir.
- Dosya sistemine yalnız `--cikti` altına yazılır.

## Sınırlar

- Yalnız Chromium (headless shell). Firefox/WebKit ve gerçek telefon için Telefon Test Ajanı ve e2e testleri gerekir.
- Kontrast, DOM ata zincirinden hesaplanır: konumlandırılmış (absolute) öğenin altındaki gerçek zemin, degrade ya da görsel zemin ölçülemez (degradeli öğe atlanır).
- Dil seçicisi ne ana ekranda ne menüden ulaşılan bir ekranda olan (ör. yalnız bir pencerenin içinde) uygulamada dil ayarlanamaz: dile bağlı denetimler o dilde yapılmaz, raporda uyarı olarak görünür.
- Çeviri değerleri yalnız `<dist>/locales/<dil>.js|json` dosyalarındaki `"anahtar": "değer"` satırlarından okunur (dosya çalıştırılmaz). Bu dosyalar yoksa İngilizce arayüzde `ü ö ç` yalnız Türkçeye özgü harfle birlikteyse bulgu olur (Almanca/Fransızca çeviri sızıntısı bu durumda kaçabilir).
- Kap sınırı ölçümü "kart" sınıf adlarına dayanır; kart gibi görünen ama bu sınıfları taşımayan kaplar için yalnız kırpılma ve yatay taşma denetlenir.
- Anlam hataları (ör. süresi geçmiş kayıt varken "her şey güncel" demek) genel değişmezle yakalanamaz; bunlar ürüne özgü testle ya da elle turla bulunur.
- Küçültme bir bulgu için en çok 60 deneme / 60 sn sürer; ardından "atlandı" adımları çıkarılıp dizi yeniden oynatılır, hata yine çıkarsa kısa dizi raporlanır; uzun dizilerde sonuç "en kısa" değil "kısaltılmış" olabilir.
- Bazı hatalar yalnız belirli veriyle çıkar (ör. dolu tablo + uzun metin); rastgele gezinti bunlara her zaman ulaşamaz. Varsayılan ayarla bulunamayan bilinen bir hata için koşu sayısı artırılabilir (süre sınırı içinde), tohum seçilemez.

- Eski pencere denetimi pencere **metninin değişip değişmediğine** bakar: dil değişince metni gerçekten aynı kalması gereken pencere (yalnız kullanıcı verisi gösteren) yanlış alarm verebilir.
- Sabit öğe kuralı, sabit öğenin atasında `transform`/`filter` varsa (kap bloğu değişir) kırpmayı gözden kaçırabilir; sabit öğe kendi kartının dışına taşsa da (`kap-disina-tasma`) denetlenmez.

## Lisanslar

- [fast-check](https://github.com/dubzzz/fast-check) — MIT
- [Playwright](https://github.com/microsoft/playwright) (`@playwright/test`) — Apache-2.0

Paketler `node_modules/` altına iner ve depoya girmez (`.gitignore`).
