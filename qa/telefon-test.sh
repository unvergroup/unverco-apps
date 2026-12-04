#!/usr/bin/env bash
# Tek komut cihaz QA: web (Playwright 3 motor, 11 profil) + Android emulatoru (API 34) + iOS (simulator) + Windows (Edge/Chrome/Firefox).
# Kullanim:  qa/telefon-test.sh [--hizli] [app_ref]
#   Varsayilan: web + Android + iOS Simulatoru (Appium + Mobile Safari) + Windows. --hizli: yalniz web + Android.
# MAC ORDUSU: iOS istegi QA_MACOS'taki HER etikete ayni anda gonderilir (vars. macos-15-intel,macos-15). Ilk makine alan
#   kosu kazanir; kuyrukta kalan kardes(ler) iptal edilir (ayrica is icindeki qa/ios/yaris.py ayni kurali uygular).
#   Hicbiri QA_QUEUE_LIMIT icinde makine alamazsa "iOS atlandı: macOS kuyruğu" (urun hatasi degil).
#   app_ref  (istege bagli) uygulama klasorlerini bu commit/etiketten al (bos = main'in guncel hali)
# QA_IOS_APPS: iOS, web ve Windows'ta yalniz bu uygulamalar (virgullu kimlik; bos=hepsi). Yayin oncesinde urunun kendisi.
# Ortam degiskenleri: QA_REF (dal, vars. main) QA_ONLY ("web,android,ios,windows" alt kumesi) QA_TIMEOUT (sn, vars. 4200)
#   QA_QUEUE_LIMIT (macOS/runner kuyruk siniri sn, vars. 2700) QA_MACOS (virgullu etiket listesi, vars. macos-15-intel,macos-15) QA_REPO
# Cikis kodu: 0 hepsi gecti | 1 urun hatasi (KALDI) | 2 altyapi ya da zaman asimi. Gerekli: gh (giris yapmis), jq, python3.
set -u
REPO="${QA_REPO:-unvergroup/unverco-apps}"; REF="${QA_REF:-main}"; APP_REF=""; WITH_IOS=1; HIZLI=0
for a in "$@"; do case "$a" in --hizli) HIZLI=1;; --ios) ;; *) APP_REF="$a";; esac; done
ONLY="${QA_ONLY:-web,android,ios,windows}"; [ "$HIZLI" = 1 ] && ONLY="web,android"; case ",$ONLY," in *,ios,*) WITH_IOS=1;; *) WITH_IOS=0;; esac; TIMEOUT="${QA_TIMEOUT:-4200}"; QLIMIT="${QA_QUEUE_LIMIT:-2700}"; MACOS="${QA_MACOS:-macos-15-intel,macos-15}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ID="t$(date +%s)$$"; T0=$(date +%s); D="$(mktemp -d)"
declare -A FILE=([web]=qa-web.yml [android]=qa-android.yml [ios]=qa-ios.yml [windows]=qa-windows.yml)
declare -A RUN=(); declare -A IOSRUN=()   # IOSRUN[etiket]=run kimligi (Mac ordusu adaylari)
mkdir -p "$D"; echo "${ONLY//,/ }" > "$D/secilen"
log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*" >&2; }
for t in gh jq python3; do command -v $t >/dev/null || { echo "Eksik arac: $t" >&2; exit 2; }; done

# 1) tetikle (REST dispatch; GraphQL gerekmez). iOS: her macOS etiketi icin ayri kosu (Mac ordusu).
dispatch() {  # $1=anahtar $2=etiket(ios icin)
  local k=$1 lbl=${2:-} args=(-f "ref=$REF" -f "inputs[istek]=$ID" -f "inputs[app_ref]=$APP_REF")
  [ "$k" = ios ] && args+=(-f "inputs[macos_runner]=$lbl")
  # Yayin testinde aday disindaki canli uygulamalar tekrar sinanmaz (iOS, web, Windows): 30 dk -> birkac dk. Tum uygulamalar haftalik toplu kosuda sinanir.
  case "$k" in ios|web|windows) [ -n "${QA_IOS_APPS:-}" ] && args+=(-f "inputs[apps]=$QA_IOS_APPS");; esac
  gh api -X POST "repos/$REPO/actions/workflows/${FILE[$k]}/dispatches" "${args[@]}" >/dev/null 2>"$D/err"
}
for k in ${ONLY//,/ }; do
  if [ "$k" = ios ]; then
    n=0; for lbl in ${MACOS//,/ }; do
      if dispatch ios "$lbl"; then n=$((n+1)); log "tetiklendi: ios @ $lbl (qa-ios.yml, ref=$REF, app_ref=${APP_REF:-guncel})"
      else log "TETIKLENEMEDI ios @ $lbl: $(head -c 300 "$D/err")"; fi
    done
    [ "$n" = 0 ] && echo "tetiklenemedi: hiçbir macOS etiketi ($MACOS)" > "$D/ios.not"
    continue
  fi
  if dispatch "$k"; then log "tetiklendi: $k (${FILE[$k]}, ref=$REF, app_ref=${APP_REF:-guncel})"
  else log "TETIKLENEMEDI $k: $(head -c 300 "$D/err")"; echo "tetiklenemedi: $(head -c 200 "$D/err")" > "$D/$k.not"; fi
done

# 2) run kimliklerini bul (run-name icinde ISTEK kimligi; iOS'ta ayrica etiket)
for k in ${ONLY//,/ }; do
  [ -f "$D/$k.not" ] && continue
  if [ "$k" = ios ]; then
    for i in $(seq 1 30); do
      while IFS=$'\t' read -r id title; do
        [ -z "$id" ] && continue
        for lbl in ${MACOS//,/ }; do case "$title" in *" $lbl") IOSRUN[$lbl]=$id;; esac; done
      done < <(gh api "repos/$REPO/actions/workflows/${FILE[ios]}/runs?event=workflow_dispatch&per_page=20" --jq ".workflow_runs[]|select(.display_title|contains(\"$ID\"))|[.id,.display_title]|@tsv" 2>/dev/null)
      [ "${#IOSRUN[@]}" -ge "$(echo ${MACOS//,/ } | wc -w)" ] && break; sleep 4
    done
    for lbl in "${!IOSRUN[@]}"; do log "aday ios @ $lbl = ${IOSRUN[$lbl]}  https://github.com/$REPO/actions/runs/${IOSRUN[$lbl]}"; done
    [ "${#IOSRUN[@]}" = 0 ] && { log "run bulunamadi: ios"; echo "run bulunamadi (tetikleme gorunmedi)" > "$D/ios.not"; }
    continue
  fi
  for i in $(seq 1 30); do
    id=$(gh api "repos/$REPO/actions/workflows/${FILE[$k]}/runs?event=workflow_dispatch&per_page=10" --jq ".workflow_runs[]|select(.display_title|contains(\"$ID\"))|.id" 2>/dev/null | head -1)
    [ -n "$id" ] && { RUN[$k]=$id; break; }; sleep 4
  done
  if [ -n "${RUN[$k]:-}" ]; then log "run $k = ${RUN[$k]}  https://github.com/$REPO/actions/runs/${RUN[$k]}"
  else log "run bulunamadi: $k"; echo "run bulunamadi (tetikleme gorunmedi)" > "$D/$k.not"; fi
done

# Mac ordusu hakemi: makine alan ilk aday (baslama zamani, run kimligi en kucuk) kazanir; kuyruktakiler iptal edilir.
# Doner: 0 karar verildi (RUN[ios] atandi ya da hepsi makinesiz bitti), 1 henuz bekleniyor.
ios_hakem() {
  local best="" bkey="" lbl id js st rn sa concl started=0 bitti=0
  for lbl in "${!IOSRUN[@]}"; do
    id=${IOSRUN[$lbl]}
    # Ayirici '|': sekme (@tsv) bash'te bosluk sayilir, bos runner_name alani kayar ve kuyruktaki is "basladi" gorunur.
    js=$(gh api "repos/$REPO/actions/runs/$id/jobs?per_page=10" --jq '.jobs[]|select(.name=="simulator")|[.status,(.runner_name//""),(.started_at//""),(.conclusion//"")]|join("|")' 2>/dev/null) || continue
    [ -z "$js" ] && continue
    IFS='|' read -r st rn sa concl <<< "$js"
    if [ -n "$rn" ] && [ "$concl" != cancelled ]; then
      started=$((started+1)); key="$sa $id"
      if [ -z "$bkey" ] || [[ "$key" < "$bkey" ]]; then bkey=$key; best=$lbl; fi
    elif [ "$st" = completed ]; then bitti=$((bitti+1)); fi
  done
  if [ -n "$best" ]; then
    RUN[ios]=${IOSRUN[$best]}; echo "$best" > "$D/ios.etiket"
    log "Mac ordusu: kazanan ios @ $best = ${RUN[ios]}  https://github.com/$REPO/actions/runs/${RUN[ios]}"
    for lbl in "${!IOSRUN[@]}"; do
      [ "$lbl" = "$best" ] && continue
      log "Mac ordusu: ios @ $lbl (${IOSRUN[$lbl]}) iptal ediliyor (kardes once makine aldi; urun sonucu degil)"
      gh api -X POST "repos/$REPO/actions/runs/${IOSRUN[$lbl]}/cancel" >/dev/null 2>&1
    done
    return 0
  fi
  if [ "$bitti" -ge "${#IOSRUN[@]}" ]; then   # hicbiri makine alamadan bitti (GitHub "not acquired")
    echo "iOS atlandı: macOS kuyruğu — $MACOS etiketlerinin hiçbiri makine alamadı (GitHub kapasitesi); ürün hatası sayılmaz" >> "$D/ios.not"
    return 0
  fi
  return 1
}

# 3) bitene kadar yokla
declare -A DONE=(); last=0
IOS_BEKLE=0; [ "${#IOSRUN[@]}" -gt 0 ] && IOS_BEKLE=1
while :; do
  now=$(date +%s); el=$((now-T0)); alldone=1
  if [ "$IOS_BEKLE" = 1 ]; then
    alldone=0
    if ios_hakem; then IOS_BEKLE=0
    elif [ "$el" -gt "$QLIMIT" ]; then
      echo "iOS atlandı: macOS kuyruğu — $MACOS ${QLIMIT}sn içinde makine alamadı; koşular iptal edildi, ürün hatası sayılmaz" >> "$D/ios.not"
      log "ALTYAPI: macOS kuyruğu (ios); adaylar iptal ediliyor"
      for lbl in "${!IOSRUN[@]}"; do gh api -X POST "repos/$REPO/actions/runs/${IOSRUN[$lbl]}/cancel" >/dev/null 2>&1; done
      IOS_BEKLE=0
    fi
  fi
  for k in "${!RUN[@]}"; do
    [ -n "${DONE[$k]:-}" ] && continue
    id=${RUN[$k]}
    st=$(gh api "repos/$REPO/actions/runs/$id" --jq '[.status,.conclusion]|@tsv' 2>/dev/null) || { alldone=0; continue; }
    status=${st%%$'\t'*}
    if [ "$status" = completed ]; then DONE[$k]=1; log "bitti: $k (${st//$'\t'/ }) $((el/60))dk"
      [ "$el" -lt 120 ] && [ "${st##*$'\t'}" = cancelled ] && echo "altyapı: koşu başlar başlamaz iptal edildi (runner etiketi $( [ "$k" = ios ] && cat "$D/ios.etiket" 2>/dev/null || echo "${k}-latest" ) artık desteklenmiyor olabilir)" >> "$D/$k.not"
      continue; fi
    alldone=0
    # kuyruk denetimi: bir is QLIMIT sn'den uzun suredir hic baslamadiysa altyapi sorunu
    q=$(gh api "repos/$REPO/actions/runs/$id/jobs?per_page=30" --jq "[.jobs[]|select(.status==\"queued\" or .status==\"waiting\")]|length" 2>/dev/null || echo 0)
    if [ "${q:-0}" -gt 0 ] && [ "$el" -gt "$QLIMIT" ]; then
      lbl="runner kuyruğu"; [ "$k" = ios ] && lbl="macOS kuyruğu"
      echo "$( [ "$k" = ios ] && echo 'iOS atlandı: macOS kuyruğu' || echo 'altyapı: runner kuyruğu') — $q iş ${QLIMIT}sn'den uzun süredir kuyrukta; koşu iptal edildi, ürün hatası sayılmaz" >> "$D/$k.not"
      log "ALTYAPI: $lbl ($k); koşu iptal ediliyor"; gh api -X POST "repos/$REPO/actions/runs/$id/cancel" >/dev/null 2>&1; sleep 10; DONE[$k]=1
    fi
  done
  [ "$alldone" = 1 ] && break
  if [ "$el" -gt "$TIMEOUT" ]; then
    [ "$IOS_BEKLE" = 1 ] && { echo "iOS atlandı: macOS kuyruğu — zaman aşımı" >> "$D/ios.not"; for lbl in "${!IOSRUN[@]}"; do gh api -X POST "repos/$REPO/actions/runs/${IOSRUN[$lbl]}/cancel" >/dev/null 2>&1; done; }
    for k in "${!RUN[@]}"; do [ -z "${DONE[$k]:-}" ] && { echo "altyapı: zaman aşımı (${TIMEOUT}sn); koşu iptal edildi" >> "$D/$k.not"; gh api -X POST "repos/$REPO/actions/runs/${RUN[$k]}/cancel" >/dev/null 2>&1; }; done
    sleep 15; break
  fi
  [ $((now-last)) -ge 60 ] && { last=$now; log "bekleniyor ($((el/60))dk): $( [ "$IOS_BEKLE" = 1 ] && printf 'ios(makine bekleniyor: %s) ' "$MACOS")$(for k in "${!RUN[@]}"; do [ -z "${DONE[$k]:-}" ] && printf '%s ' "$k"; done)"; }
  sleep 20
done

# 4) gunlukleri topla (artifact gerekmez) ve tabloyu bas
for k in "${!RUN[@]}"; do
  id=${RUN[$k]}
  gh api "repos/$REPO/actions/runs/$id" > "$D/$k.run.json" 2>/dev/null
  gh api "repos/$REPO/actions/runs/$id/jobs?per_page=50" --jq '.jobs' > "$D/$k.jobs.json" 2>/dev/null
  gh run view "$id" -R "$REPO" --log > "$D/$k.log" 2>"$D/$k.logerr" || echo "günlük okunamadı: $(head -c 200 "$D/$k.logerr")" >> "$D/$k.not"
done
echo "Kapsam: ${ONLY} | iOS Simülatörü: $( [ "$WITH_IOS" = 1 ] && echo "dahil (Mac ordusu: $MACOS; koşan: $(cat "$D/ios.etiket" 2>/dev/null || echo yok))" || echo "kapalı; iPhone kapsaması web işindeki WebKit iPhone profilleridir" )"
echo "Toplam bekleme: $(( ($(date +%s)-T0)/60 )) dk | istek=$ID | ref=$REF | app_ref=${APP_REF:-guncel}"
python3 -I "$HERE/report/telefon_ozet.py" "$D"; rc=$?
echo "Ham günlükler: $D"
exit $rc
