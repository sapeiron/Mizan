# Yol Haritası

> Her faz bağımsız olarak çalışır halde bitirilir ve `tsc --noEmit` + cihazda manuel kontrol ile doğrulanır.
> Sıra, önce mevcut verinin doğruluğu, sonra görünüm, sonra yeni özellikler mantığıyla kuruldu.

## Faz 0 — Hafıza ve başlangıç ✅ (2026-10-27)
- [x] Tüm kod okundu, `docs/` hafıza dosyaları ve `CLAUDE.md` oluşturuldu
- [x] Commit edilmemiş mevcut işin commit'lenmesi (TD-09) — `dev` dalı, `6f406fc`

## Faz 1 — Veri doğruluğu ve kritik hatalar
Hedef: girilen her kayıt doğru tarih ve tutarla saklanır.
- [x] `src/core/utils/format.ts`: `toLocalDateString`, `parseAmount` (virgül/nokta) (BUG-01, BUG-02)
- [x] Tüm formlarda tutar doğrulaması (> 0, sayı) (BUG-02)
- [ ] `formatMoney`, `formatGold` ve kopya sabitlerin birleştirilmesi (BUG-12, TD-01) — Faz 2 bileşenleriyle birlikte
- [x] `PRAGMA user_version` tabanlı migration altyapısı (TD-02) — 2026-10-27, şema v1
- [x] Bildirim yönlendirmesi düzeltmesi (BUG-05, cihaz testi bekliyor), geçmiş tarihli hatırlatma (BUG-06), sil/içe aktarda bildirim temizliği (BUG-07)
- [x] `.gitignore`: `.gradle/`, `.idea/` (TD-06)
- Doğrulama: gece 01:00'de kayıt -> doğru gün; `12,50` -> 12.5; bildirime tıklama -> Borçlar ekranı.

## Faz 2 — Tasarım sistemi ve görsel yenileme
Hedef: tüm ekranlar `DESIGN_SYSTEM.md`'ye uyar, koyu tema her yerde çalışır.
- [x] `colors.ts` token'larını DESIGN_SYSTEM'e göre güncelle (2026-10-27)
- [x] `app.json` `userInterfaceStyle: "automatic"` (BUG-04) — Android'de etkisiz (expo-system-ui yok), rebuild gerekmedi
- [x] `SegmentedControl`, `AppDialog` (+ `AppAlert`) bileşenleri (öne çekildi: BUG-13 ve kullanıcı isteği)
- [ ] Kalan ortak bileşenler: `Screen`, `Card`, `AmountText`, `Button`, `FormField`, `ListRow`, `EmptyState`, `Sheet`
- [x] Income, Expense, Debts temaya bağlandı; header + tab bar temalı
- [x] Settings ve Dashboard'u taşı; çift başlık (BUG-03); App/StatusBar/navigation teması
- [x] TD-04 kalanı (Pressable, dokunma hedefleri) — 2026-10-30, `components/Touchable`
- [x] Emoji kaldır, Pressable + ripple, dokunma hedefleri
- Doğrulama: her ekran açık/koyu ekran görüntüsü; kontrol listesi.

## Faz 3 — Kategoriler ve düzenleme
- [x] Gelir/gider formunda kategori seçimi (ikonlu ızgara) (BUG-08) — 2026-10-27, şema v2
- [x] Kategori yönetimi (ekle/düzenle/arşivle/geri al) — 2026-10-30, Ayarlar > Kategoriler
- [x] Kayıt düzenleme: gelir, gider (FEAT-05) — 2026-10-27
- [x] Borç düzenleme + silme (FEAT-05 kalanı), vade/hatırlatma temizleme (BUG-18) — 2026-10-27
- [x] Listede ay seçimi (BUG-10) — 2026-10-27, `MonthSelector` (+ BUG-19)
- [x] Borç ödemesi -> otomatik gelir/gider kaydı (FEAT-06 kısmi, kullanıcı isteği) — 2026-10-27, şema v3

## Ara adım — Navigasyon (K5) ✅ kısmen (2026-10-27)
- [x] Gelir + Gider -> tek "İşlemler" sekmesi (`TransactionsScreen` + `TransactionForm` modalı); eski Income/Expense ekranları silindi
- [x] "Varlıklar" sekmesi (Faz 4a ile)

## Faz 4 — Hesaplar
### 4a ✅ (2026-10-27)
- [x] Migration v4: `accounts`, `transfers`, `transactions.account_id` (+ index)
- [x] `AccountService` (hesaplanan bakiye, bakiye düzeltme, arşiv), `AccountForm`, `AssetsScreen`, Varlıklar sekmesi
- [x] Yedek dışa/içe aktarma ve "Tüm verileri sil" yeni tabloları kapsıyor (eski yedekler hesapsız içe aktarılır)
### 4b-1 ✅ (2026-10-28, kullanıcı doğruladı)
- [x] İşlem formunda hesap seçimi (hesap seçilince para birimi hesabınki olur; altın işlemleri hesapsız)
- [x] İşlemler listesinde hesap adı
- [x] Borç ödemesinde hesap seçimi; "Ödendi/Tahsil Et" artık kalanla dolu ödeme modalı (`settleDebt` kaldırıldı)
### 4b-2 ✅ (2026-10-28, kullanıcı doğruladı)
- [x] Hesaplar arası transfer (farklı para biriminde iki tutar; kart borcu ödeme = bankadan karta transfer)
- [x] Hesap detayı: hareketler (işlemler + transferler), transfer silme
- Not: hesap kartına dokun = detay, basılı tut = düzenle. Transferler aylık gelir/gider raporlarına girmez (doğru: para el değiştirmiyor).

## Faz 5 — Yatırımlar (kapsam kesinleşti, bkz. Kararlar K2, K3, K7)
### 5a ✅ (2026-10-28, kullanıcı doğruladı)
- [x] Varlık türleri: **altın** (gram, çeyrek, yarım, tam), **gümüş** (gram), **döviz** (USD, EUR). Hisse/fon/kripto/mevduat kapsam dışı.
- [x] Migration v5: `investment_transactions` (alış/satış, miktar, TRY birim fiyat, isteğe bağlı TL hesabı) + `rates` önbelleği
- [x] `RateService`: Truncgil v4 (3 deneme, önbellek kırma) -> yedek fawazahmed0; 30 dk tazelik; çevrimdışı son değer
- [x] Varlıklar'da yatırım bölümü: portföy değeri/maliyet/K-Z, pozisyonlar, güncel fiyatlar tablosu, Yenile; `InvestmentForm` (Al/Sat)
- [x] Yatırım işlemi TL hesabı bakiyesini etkiler; yedek/veri silme kapsıyor
### 5b ✅ (2026-10-28, cihazda doğrulandı)
- [x] Yatırım detay ekranı (`InvestmentDetail` stack): elde kalan, değer, maliyet, ortalama, K/Z, gerçekleşen K/Z, Al/Sat, işlem geçmişi (dokun = sil)
- [x] Hesap detayında yatırım hareketleri (dokun = yatırım detayı); tamamı satılmış pozisyonlar Varlıklar'da listeleniyor

## Ara adım — Zümrüt tema (2026-10-28, kullanıcı isteği): açık tema onaylandı
- [x] Açık/koyu yeşil palet (bkz. DESIGN_SYSTEM), `readableTextOn`, splash `#047857` (rebuild'de görünür), Ayarlar kaydırılabilir
- [x] Koyu tema rev. 2 (2026-10-29): nötr antrasit katmanlar + zümrüt gradyanlı `HeroCard` (3 ekran). Kullanıcı onayladı (`ee56981`)

## Faz 6 — Kredi kartı taksitleri ✅ (2026-10-29, cihazda doğrulandı) (K4, K8)
- [x] Migration v6: `installment_plans` + `transactions.installment_plan_id/installment_no` + `accounts.due_notification_id`. Ayrı `installments` tablosu yerine her taksit kendi ayına tarihli gider işlemi (K8)
- [x] Gider formunda kredi kartı seçilince "Tek çekim / Taksitli" + taksit sayısı (2,3,4,6,9,12), aylık tutar önizlemesi; ilk taksit tarihi ileri olabilir
- [x] Borçlar > **Taksitler** sekmesi: bu ayın taksit yükü, devam eden planlar, ilerleme (ödendi/toplam), sonraki taksit, kalan; plana dokun = sil; + taksitli alışveriş (kart önseçili)
- [x] İşlemler'de "Taksit i/N" etiketi; taksit tekil düzenlenmez, silmek planı siler
- [x] Kart son ödeme günü aylık hatırlatması (bir gün önce 10:00, MONTHLY trigger); ekle/düzenle/arşivle ve içe aktarmada senkron (FEAT-03)
- [x] Borç ödeme geçmişi + kapanan kayıtlar (FEAT-06) — 2026-10-30

## Ara adım — Dashboard yenileme ✅ (2026-10-27, kullanıcı isteği)
- [x] Bar grafik yerine: ay neti kahraman kartı + gelir/gider + "gelirin %X'i harcandı" çubuğu, kategori bazlı harcama dağılımı (ilk 5 + Diğer), borç durumu kutuları, döviz/altın aylık netleri. Faz 7 bunun üzerine kurulacak.

## Faz 7 — Net varlık panosu ✅ (2026-10-30, cihaz testi kullanıcıda)
- [x] Dashboard: toplam net varlık (TRY), hesap/yatırım/alacak/kart borcu/borç dağılımı (FEAT-04, BUG-09). Aylık nakit akışı zaten hero kartta.

## Taksit ödeme modeli (K10) ✅ (2026-11-12, cihaz testi kullanıcıda)
- [x] Migration v7 `installments`; eski planlar: bugüne kadarki taksitler ödenmiş (gider kaydı kalır), sonrakiler ödenmemiş
- [x] Taksit gideri yalnız "Taksit Öde" ile oluşur; birden fazla taksit önceden ödenebilir; ödeme geri alınabilir
- [x] Girişte "Daha önce ödenmiş taksit" ve kartın son ödeme gününe göre taksit tarihi

## Hesap makinesi, kart ekstresi, profiller ✅ (2026-11-18, cihaz testi kullanıcıda)
- [x] Hesap makinesi: tüm sekme başlıkları + gelir/gider tutar alanı ("Tutara Aktar")
- [x] Migration v8; kartla tek çekim = 1 taksitlik plan; ekstre tarihine göre vade; Kart sekmesi, Ekstreyi Öde
- [x] Profiller: ayrı veritabanı, başlıkta avatar ile geçiş, Ayarlar > Profil, bildirimler profile bağlı

## Yayın hazırlığı (2026-10-30, kullanıcı kararı: APK ile dağıtım)
- [x] Kalan işler: kategori yönetimi, yedek güvenliği (BUG-11), borç geçmişi (FEAT-06), BUG-22, TD-01/04/10, BUG-12
- [x] `eas.json` `preview`: APK (`buildType: apk`), `autoIncrement` (versionCode EAS'ta, `appVersionSource: remote`); Ayarlar sürümü `expo-constants`'tan
- [ ] Kullanıcı: telefonda test, commit, `npx eas-cli login` + `npx eas-cli build -p android --profile preview` (ilk derlemede EAS imza anahtarı üretir ve saklar)
- [ ] Kullanıcı: test verilerini sıfırla, APK linkini paylaş; kodu GitHub özel repoya gönder
- Ertelenen: Q5 font (kullanıcı istemedi), TD-07 test altyapısı, ortak `Button`/`Card` bileşenleri

## Navigasyon notu
Bottom tab en fazla 5 sekme. Yeni bölümlerle önerilen yapı (Faz 2–4 arasında karar verilecek):
`Özet` · `İşlemler` (gelir+gider tek liste, FAB ile ekle) · `Varlıklar` (hesaplar + yatırımlar) · `Borçlar` (borç/alacak/taksit) · `Ayarlar`.

## Alınan kararlar
- **K1 (2026-10-27)** Geliştirme `dev` dalında; `main` kararlı sürüm. Merge kullanıcı isteğiyle.
- **K2 (2026-10-27)** Kur/fiyatlar ücretsiz, anahtarsız bir API'den otomatik çekilir. Uygulama "offline-first" kalır: fiyat yoksa son önbellek gösterilir.
  - Aday 1: Truncgil Finans (`finans.truncgil.com`) — TRY bazlı döviz + gram/çeyrek/yarım/tam altın + gümüş piyasa fiyatı tek istekte. Türk altın türleri için en uygun.
  - Aday 2 (yedek): fawazahmed0 currency-api (jsDelivr CDN) — USD/EUR/XAU/XAG; çeyrek vb. ons fiyatından hesaplanmak zorunda (piyasa primi yok).
  - **Doğrulandı 2026-10-28:** Truncgil v4 `https://finans.truncgil.com/v4/today.json` (sayısal `Buying/Selling/Change`; anahtarlar `USD, EUR, GRA, CEYREKALTIN, YARIMALTIN, TAMALTIN, GUMUS`; `Update_Date`). v4'te bazı dövizler (JPY) 100× hatalı -> sadece kullandığımız anahtarlar, >0 kontrolü. İstekler aralıklı boş/yanıtsız dönüyor, `Cache-Control` 10 yıl -> retry + `?_=` + no-cache. Yedek: `cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.json` (TRY başına birim; altın/gümüş ons -> gram /31.1034768); son 24 saatte Truncgil fiyatı olan varlığı ezmez.
- **K3 (2026-10-27)** Yatırım türleri yalnızca kıymetli madenler (altın, gümüş) ve döviz.
- **K4 (2026-10-27)** Taksit = yalnızca kredi kartı taksiti. Banka kredisi yok. Kredi kartı Faz 4'te hesap türü olarak gelir; taksit planları karta bağlanır.

- **K5 (2026-10-27)** Navigasyon: `Özet · İşlemler · Varlıklar · Borçlar · Ayarlar`. Gelir ve Gider tek "İşlemler" sekmesinde (üstte Gelir/Gider seçici, birleşik liste, + ile ekle). "Varlıklar" = hesaplar + yatırımlar.
- **K6 (2026-10-27)** Para `REAL` kalır; hesaplamalardan sonra yuvarlama (para 2 hane, gram altın 3 hane) (TD-03).
- **K8 (2026-10-28)** Taksit modeli: plan oluşturulurken N adet tarihli gider işlemi üretilir (tutar ToplamN'e bölünür, kuruş farkı son taksitte; tarih = ilk taksit + i ay, ay sonuna kırpılır). Böylece aylık rapor o ayın taksitini, kart bakiyesi borcun tamamını (limit blokesi) gösterir. "Ödenmiş" = tarihi bugün veya öncesi.
- **K14 (2026-12-02, kullanıcı onayladı)** Yatırım (altın/gümüş/döviz) alış/satışı gelir/gider sayılmaz; İşlemler'de "Yatırım" türü, Özet'te ayrı satır, raporda ayrı bölüm. Kullanıcı gider saymak isterse değiştirilebilir.
- **K13 (2026-11-18, kullanıcı kararı)** Profiller tamamen ayrı veri (her profil ayrı veritabanı dosyası), sosyal uygulamalardaki hesap değiştirme gibi; mevcut veri "Birincil" profil.
- **K12 (2026-11-18, kullanıcı kararı)** Kartla tek çekim harcama da taksit gibi: 1 taksitlik plan, hesap kesim/son ödeme gününe göre ekstresinin vadesinde ödenecek görünür, "Öde"/"Ekstreyi Öde" ile gider olur. Taksitlerin ilk vadesi de ekstreye göre hesaplanır.
- **K11 (2026-11-12, kullanıcı kararı)** Uzaktan güncelleme: `expo-updates` + EAS Update, `runtimeVersion: appVersion`; JS değişiklikleri `eas update` ile, native değişiklikler yeni APK ile (bkz. PROJECT Dağıtım). İlk OTA destekli APK: 1.0.1.
- **K10 (2026-11-12, kullanıcı kararı, K8'in yerine)** Taksit gideri ödendiğinde oluşur: plan taksitleri ödenmemiş olarak tutar (kart borcuna dahil, gider değil); "Taksit Öde" seçilen hesaptan bugünün tarihli gider yazar ve kart borcunu düşürür. Kart ekstresi transferle ödenirken taksit tutarı transfere dahil edilmez (formlarda uyarı). Varsayım (kullanıcı yanıtlamadı): kart borcu ödenmemiş tüm taksitleri içerir.
- **K9 (2026-10-30)** Dağıtım: arkadaşlara APK (EAS `preview` profili), Play Store yok. Paket adı `com.shambaiia.Mizan` kalır. Font değişmez (Q5 kapandı: sistem fontu).
- **K7 (2026-10-28, varsayılan, kullanıcı değiştirebilir)** Portföy **alış** fiyatıyla değerlenir (bugün bozdursan alacağın); alım formu **satış**, satım formu **alış** fiyatını önerir (düzenlenebilir). Maliyet: ortalama maliyet yöntemi. Yatırım işlemi yalnızca TL hesabına bağlanabilir.

## Açık kararlar (kullanıcıya sorulacak)
- (Açık karar yok. Q5 -> K9: sistem fontu.)
