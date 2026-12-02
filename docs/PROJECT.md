# Mizan — Proje Haritası

> Son doğrulama: 2026-10-27 (tüm kaynak dosyalar okundu, `tsc --noEmit` temiz)

## Vizyon

Sahibinin kendi bütçesini yönettiği kişisel mobil uygulama. Hedef görünüm:
- Hesaplardaki para (banka, nakit, kredi kartı) — **henüz yok**
- Yatırımlar: yalnızca altın, gümüş, döviz; güncel değer ücretsiz API'den — **kısmen**: yalnızca işlemlerde para birimi olarak altın/döviz var, gümüş ve fiyat yok
- Borçlar / alacaklar — **var** (kısmi ödeme dahil)
- Taksitler: yalnızca kredi kartı taksitleri — **yok** (gider kaydında yalnızca vade + hatırlatma alanı var)
- Gelir / gider takibi ve aylık özet — **var**

## Stack

| Alan | Seçim |
|---|---|
| Framework | Expo SDK 54, React Native 0.81.5, React 19.1, New Architecture açık |
| Dil | TypeScript 5.9 (strict ayarı: `tsconfig.json`'a bak) |
| Veri | `expo-sqlite` (sync open, async sorgular), dosya: `mizan.db` |
| Navigasyon | React Navigation 7: native-stack (Root) > bottom-tabs (5 sekme) |
| Grafik | `react-native-gifted-charts` (peer: `react-native-svg`, `react-native-linear-gradient` — import edilmese de ŞART) |
| Bildirim | `expo-notifications` — yalnızca local, push yok |
| Yedek | `expo-file-system` + `expo-sharing` + `expo-document-picker` (JSON) |
| Tema | Kendi `ThemeContext`'i + `AsyncStorage` (`APP_THEME` anahtarı) |
| İkon | `@expo/vector-icons` (Ionicons) |
| Android izinleri | `app.json` `android.permissions`: `USE_EXACT_ALARM` (hatırlatmalar zamanında çalsın diye) |

Native değişiklik akışı (`app.json`, native paket ekle/çıkar): `npx expo prebuild -p android --no-install` (mevcut `android/`'ı günceller) -> Metro'yu durdur -> `npx expo run:android`. `android/` gitignore'da; elle düzenleme yapma, her şey `app.json`/config plugin üzerinden.

Metro çalışırken **yeni klasör** eklenirse (ör. `src/features/accounts/`) Windows'ta izleyici görmeyebilir -> `UnableToResolveError`. Çözüm: Metro'yu durdur, `npx expo start -c`, uygulamada `r` (native rebuild gerekmez; `adb reverse tcp:8081` açık kalır). Mümkünse yeni dosyaları mevcut klasörlere koy ya da kullanıcıya önceden haber ver.

Paket kaldırmadan önce: yalnızca `src/` import'larına değil, diğer paketlerin `peerDependencies`'ine de bak (`grep -l "<paket>" node_modules/*/package.json`).

Çalıştırma: `npx expo run:android` (native build, fiziksel cihaz: Samsung Galaxy S23 `SM_S911B`, USB). `adb` PATH'te değil: `$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe`. Git: çalışma dalı `dev`, kararlı dal `main`. `android/` ve `ios/` gitignore'da (prebuild ile üretilir). Paket adı: `com.shambaiia.Mizan` (kalıcı, dağıtıldı sayılır). EAS projectId `app.json`'da.

Dağıtım (K9): APK, `npx eas-cli build -p android --profile preview` (EAS bulutunda; `/android` gitignore'da olduğundan prebuild `app.json`'dan üretir, native ayarlar app.json'da tutulmalı). İmza anahtarı EAS'ta saklanır; kaybolursa güncelleme kurulamaz. versionCode EAS'ta otomatik artar; kullanıcıya görünen sürüm `app.json` `version`.

Güncelleme (K11, EAS Update, `expo-updates`): `runtimeVersion.policy = appVersion`, kanal `preview` (APK) / `production`.
- **Yalnız JS/TS değişikliği** (ekranlar, servisler, migration'lar): `version` DEĞİŞMEZ, commit, sonra `npx eas-cli update --channel preview --platform android --message "..."`. Telefonlar açılışta indirir, sonraki açılışta uygular.
- **Native değişiklik** (yeni native paket, izin, ikon/splash, app.json plugin): `version` artırılır (runtime değişir), commit, `npx eas-cli build -p android --profile preview`, yeni APK paylaşılır (silmeden üzerine kurulur).
- **Migration içeren güncelleme geri alınmaz** (`eas update:rollback` / eski güncellemeyi yeniden yayınlama yok): eski kod daha yeni şema sürümünü görünce açılmaz ("Veritabanı sürümü ... yeni"). Hata olursa düzeltip yeni güncelleme yayınlanır.
- `version` artırılıp APK alınmazsa OTA güncellemeler eski APK'lara ulaşmaz (runtime farklı).

## Dosya haritası

```
App.tsx                       DB init, bildirim izni, bildirime tıklama -> navigate, ThemeProvider
index.ts                      registerRootComponent
src/
  core/
    database/db.ts            initDatabase (FK + migration + seed), clearAllData, getDB
    database/migrations.ts    Sürümlü şema migration'ları (user_version)
    services/BackupService.ts JSON dışa aktarma (Android: klasöre kaydet veya paylaş) / içe aktarma (seçici */*); içe aktarma önce parseBackup ile doğrular, sonra tek transaction'da değiştirir (hata = eski veri korunur)
    services/backupValidation.ts Saf: parseBackup (JSON, meta.app, tablolar, zorunlu alanlar), BackupFormatError
    services/NotificationService.ts  local bildirim kanal/izin/planlama/iptal
    theme/colors.ts           lightColors / darkColors (yalnızca Dashboard kullanıyor)
    theme/ThemeContext.tsx    light | dark | system
  core/utils/format.ts        toLocalDateString, parseLocalDate, parseAmount, amountToInput, formatMoney, roundAmount
  core/utils/pickDateTime.ts  pickDateTimeAndroid (Android'de datetime modu yok: tarih + saat diyaloğu)
  components/
    Touchable.tsx             Pressable + basılıyken opaklık; TouchableOpacity yerine her yerde (TD-04)
    Calculator.tsx            CalculatorHost + Calculator.open({ initial, onUse }) — alttan açılan hesap makinesi; mantık core/utils/calc.ts (saf, eval yok)
    (core/services/ReportService.ts + core/utils/report.ts: aylık Excel raporu — bkz. CHANGELOG 2026-12-02)
    HeaderActions.tsx         Tüm sekme başlıklarının sağı: hesap makinesi + aktif profil avatarı
    ProfileSwitcher.tsx       ProfileSwitcherHost + ProfileSwitcher.open(), ProfileAvatar — profil geçiş/ekle/yeniden adlandır/sil
    SegmentedControl.tsx      Çip tabanlı tekli seçim (Picker yerine)
    AppDialog.tsx             AppDialogHost + AppAlert.alert (Alert.alert yerine, temalı)
    CategoryPicker.tsx        Kategori ikon ızgarası (4'lü)
    HeroCard.tsx              Ekran üstü özet kartı: koyuda zümrüt gradyan (react-native-linear-gradient), açıkta beyaz; içerik hero* token'ları
    AccountPicker.tsx         Yatay kaydırmalı hesap çipleri (+ isteğe bağlı "Hesapsız"); işlem formu, borç ödemesi
    MonthSelector.tsx         Önceki/sonraki ay (gelecek kapalı, hep ayın 1'i); Dashboard, Gelir, Gider
  features/accounts/
    services/AccountService.ts      getAccounts/getAccount (bakiye hesaplı), add, update (bakiye düzeltme), archive
    services/TransferService.ts     addTransfer, deleteTransfer (soft), getAccountMovements (işlem + transfer UNION ALL)
    services/RateService.ts         getCachedRates, refreshRates (Truncgil retry -> yedek), getRates (30 dk)
    services/InvestmentService.ts   getHoldings, getTransactions(asset), addTransaction (satış ≤ eldeki, TL hesap), deleteTransaction (sonraki satışı bozmuyorsa)
    investmentAssets.ts             INVESTMENT_ASSETS (etiket, birim, ondalık, ikon, Truncgil anahtarı), ASSET_ORDER, formatQuantity, roundQuantity
    investmentCalc.ts               Saf: computeHoldings, parseTruncgil, parseFallbackRates (Node/tsx ile test edilir)
    netWorthCalc.ts                 Saf: computeNetWorth (hesap/yatırım/alacak/kart borcu/borç -> TL, alış kuru; eksik kurlar listelenir)
    components/NetWorthCard.tsx     Özet'teki net varlık kartı (toplam, yığılmış çubuk, kalem satırları)
    components/InvestmentForm.tsx   Al/Sat, varlık ızgarası, miktar, birim fiyat (piyasa önerisi), toplam, TL hesap, tarih
    components/InvestmentsSection.tsx Varlıklar'daki yatırım bloğu: portföy, pozisyonlar, güncel fiyatlar + Yenile
    components/AccountForm.tsx      Tam ekran hesap ekle/düzenle/arşivle modalı
    components/TransferForm.tsx     Nereden/Nereye, farklı para biriminde iki tutar, tarih, not
  features/transactions/
    components/TransactionForm.tsx  Tam ekran gelir/gider ekle-düzenle modalı (vade/hatırlatma yalnız giderde; kartta Taksitli seçeneği, presetInstallment)
    components/InstallmentsPanel.tsx Borçlar > Taksitler sekmesi içeriği (bu ay ödenecek, planlar, dokun = plan ekranı)
    components/InstallmentPlanModal.tsx Plan ekranı: Taksit Öde (sonraki N taksit, kaynak hesap), taksit listesi (dokun = ödemeyi geri al), planı sil
    components/CategoryForm.tsx     Kategori ekle/düzenle (ad, renk, simge), arşivle/geri al
    components/CardPaymentModal.tsx Ekstreyi Öde: kart seç, kaynak hesap, ay sonuna kadarki tüm ödenmemişleri öde
    components/DebtHistoryModal.tsx Borç geçmişi: toplam/ödenen/kalan, ödemeler (dokun = geri al), kapanmışı sil
    services/InstallmentService.ts  createPlan (paid_count, next_due_date), payInstallments, revertPayment, getInstallments, deletePlan, getPlans, getMonthlyTotals
    installmentCalc.ts              Saf: addMonthsClamped, splitInstallments, nextDueDate, statementDueDate
    services/TransactionService.ts  getMonthlyTransactions (gelir+gider, kategori join)
    options.ts                CURRENCY_OPTIONS, GOLD_TYPE_OPTIONS
    types/index.ts            Transaction, Debt, DTO'lar, CurrencyCode, GoldType
    services/CategoryService.ts getCategories(type, includeId), getAllCategories, add/update, setArchived; SYSTEM_CATEGORY_IDS
    services/IncomeService.ts add / update / getMonthly (kategori join) / getMonthlySummary / delete (soft)
    services/ExpenseService.ts aynı; update ve delete eski bildirimi iptal eder
    services/DebtsService.ts  add / update (ödenen korunur) / delete (kalıcı) / getActive / addPayment (gelir/gider kaydı, isteğe bağlı hesap) / revertPayment / getDebtSummary
  navigation/
    RootNavigator.tsx         Stack: "Root" -> TabNavigator; "AccountDetail" (header açık)
    TabNavigator.tsx          Dashboard, Transactions, Assets, Debts, Settings (K5)
  screens/
    DashboardScreen.tsx       MonthSelector; ay neti (TL) + gelir/gider + harcama oranı; net varlık (ay bağımsız, NetWorthCard); kategori dağılımı (TL, ilk 5 + Diğer); borç durumu; döviz/altın netleri. Grafik kütüphanesi şu an kullanılmıyor (paket peer-dep nedeniyle duruyor)
    AccountDetailScreen.tsx   Stack ekranı (RootNavigator "AccountDetail", param accountId): bakiye kartı, Transfer/Düzenle, hareketler (işlem/transfer/yatırım); transfere dokun = sil, yatırıma dokun = yatırım detayı
    InvestmentDetailScreen.tsx Stack ekranı ("InvestmentDetail", param asset): pozisyon özeti, Al/Sat, işlem geçmişi (dokun = sil)
    AssetsScreen.tsx          "Varlıklar" (karta dokun = detay, basılı tut = düzenle, ≥2 hesapta Transfer): para birimi başına net (varlık − kart borcu), hesap listesi (kartta limit/kullanılabilir/kesim/son ödeme), yatırımlar yer tutucu, FAB
    TransactionsScreen.tsx    "İşlemler" sekmesi: MonthSelector, ay TL toplamları, Tümü/Gelir/Gider filtresi, birleşik liste, FAB, silme (debt_id -> revertPayment)
    DebtsScreen.tsx           Borçlarım/Alacaklarım/Taksitler sekmeleri, FAB, ekle/düzenle/sil modalı (editingDebt), kısmi ödeme modalı, "Kapanan kayıtlar" + DebtHistoryModal
    SettingsScreen.tsx        Tema, Kategoriler bağlantısı, yedek dışa/içe aktar, tüm veriyi sil, sürüm (expo-constants)
    CategoriesScreen.tsx      Stack "Categories": Gider/Gelir kategorileri, arşivlenenler, CategoryForm
```

## Veri modeli (SQLite)

Para tutarları `REAL`. Tarihler `TEXT`. ID'ler `TEXT` (UUID, `expo-crypto`). `PRAGMA foreign_keys = ON`.

- **currencies**: `code` PK (TRY, USD, EUR, GOLD), `symbol`, `name_tr`, `is_active`
- **categories**: `id` PK, `name`, `type` (INCOME|EXPENSE), `icon`, `color`, `is_archived`, zaman damgaları
  - Seed: 14 varsayılan (bkz. `DEFAULT_CATEGORIES`); UI: `CategoryPicker` ile zorunlu seçim
- **transactions**: `id`, `amount`, `currency_code` FK, `gold_type` (gram|ceyrek|yarim|tam|NULL), `category_id` FK, `note`, `date` (YYYY-MM-DD), `type` (INCOME|EXPENSE), `due_date`, `reminder_date`, `notification_id`, `debt_id` (v3, FK'sız), `created_at`, `updated_at`, `deleted_at` (soft delete)
- **accounts** (v4): `id`, `name`, `type` (BANK|CASH|CREDIT_CARD), `currency_code` (TRY|USD|EUR; altın hesap değil, yatırım), `opening_balance`, `credit_limit`, `statement_day`, `due_day` (1–31, yalnız kart), `due_notification_id` (v6), `is_archived`, zaman damgaları
- **installment_plans** (v6): `id`, `account_id` FK (kredi kartı), `description`, `category_id` FK, `total_amount` (>0), `installment_count` (2–36), `first_date`, `created_at`, `deleted_at`
- **installments** (v7): `id`, `plan_id` FK, `installment_no`, `due_date`, `amount` (>0), `paid_at` (NULL = ödenmedi), `transaction_id` (Taksit Öde'nin gider kaydı; FK yok, NULL = girişte "önceden ödendi")
- **investment_transactions** (v5): `id`, `asset` (USD|EUR|GOLD_GRAM|GOLD_CEYREK|GOLD_YARIM|GOLD_TAM|SILVER_GRAM), `side` (BUY|SELL), `quantity` (>0; gr/adet/döviz birimi), `unit_price` (TRY), `date`, `account_id` FK (yalnız TL hesabı), `note`, `created_at`, `deleted_at`
- **rates** (v5): `asset` PK, `buying`, `selling` (TRY), `change_pct`, `source` (truncgil|currency-api), `provider_time`, `fetched_at`. Yedeğe alınmaz.
- **transfers** (v4): `id`, `from_account_id` FK, `to_account_id` FK, `amount` (kaynak para birimi), `to_amount` (hedef para birimi; aynıysa eşit), `date`, `note`, `created_at`, `deleted_at`. Gelir/gider değildir, aylık raporlara girmez. Kart borcu ödemesi = bankadan karta transfer.

SQLite tuzağı: `UNION ALL` sorgusunda `ORDER BY` yalnız takma adlı (`AS`) sonuç sütunlarını eşler; `t.created_at` yerine `t.created_at AS created_at` yaz.
- **debts**: `id`, `contact_name`, `amount`, `remaining_amount`, `currency_code` FK, `gold_type`, `type` (OWE|RECEIVABLE), `due_date`, `reminder_date`, `notification_id`, `note`, `is_settled`, `settled_at`, zaman damgaları
  - Ayrı ödeme tablosu yok; ödemeler `transactions` içinde `debt_id` ile tutulur (v3'ten itibaren).

**Şema sürümü: v8** (`PRAGMA user_version`). v1 taban şema; v2 kategori ikon düzeltmesi; v3 `transactions.debt_id` + `cat_debt_collection`; v4 `accounts`, `transfers`, `transactions.account_id`; v5 `investment_transactions`, `rates`; v6 `installment_plans`, `transactions.installment_plan_id/installment_no`, `accounts.due_notification_id`; v7 `installments` (+ eski plan giderlerinin dönüşümü); v8 `installment_plans` yeniden kuruldu: `installment_count` 1–36 (1 = kartla tek çekim), `purchase_date` (taksitler geçici tabloya alınıp geri konur; FK'ler açık kalır).

Profiller (K13): `core/profile/profiles.ts` (AsyncStorage `PROFILES`: liste + aktif), her profil ayrı SQLite dosyası (`databaseName`: ilk profil `mizan.db` = eski veri, diğerleri `mizan-<id>.db`). `db.selectDatabase(name)` + `initDatabase()`; bağlantılar açık kalır. `ProfileContext` (açılış, `switchTo`, `add`, `rename`, `remove` = dosyayı siler), `App.tsx` navigasyonu `key={active.id}` ile yeniden kurar. Bildirimler `profileId` taşır (dokununca o profile geçer), birden fazla profilde başlıkta profil adı; `NotificationService.cancelProfile` yalnız o profilin hatırlatmalarını iptal eder (veri silme/içe aktarma). Yedek ve "Tüm Verileri Sil" aktif profile uygulanır. Tema genel.

Kart harcamaları (K12): kredi kartıyla yeni gider = plan (tek çekim 1 taksit, taksitli N). İlk vade `installmentCalc.statementDueDate(alışveriş, hesap kesim, son ödeme)`: hesap kesimden sonra = sonraki ekstre; son ödeme günü hesap kesimden küçükse ertesi ay. Borçlar > **Kart** sekmesi: bu ay sonuna kadar ödenecek (gecikmiş dahil), **Ekstreyi Öde** (`CardPaymentModal`, `InstallmentService.payDue(kart, ayın son günü)`), açık planlar, "Ödenenler" katlanır.

Taksitler (K10, K8'in yerine): `createPlan` plan + N `installments` satırı yazar (gider yok). Ödenmemiş taksitler yalnız kart bakiyesine girer (`BALANCE_SQL` son terimi). "Taksit Öde" (`payInstallments`) sonraki N taksit için bugünün tarihli GİDER yazar (kaynak: aynı para birimli banka/nakit hesabı veya hesapsız; `installment_plan_id/no` dolu), taksiti `paid_at`/`transaction_id` ile kapatır -> kart borcu düşer. Geri alma: `revertPayment` (İşlemler'de taksit kaydını silmek de bunu çağırır). Girişte "önceden ödenmiş" taksitler gider/borç oluşturmaz. Tarihler sıradaki ödenmemiş taksitten sayılır (`next_due_date`); form kartın son ödeme gününü önerir. Plan silme = plan + ödeme giderleri soft-delete. Eski yedekler (installments yok) içe aktarılırken v7 ile aynı dönüşüm uygulanır. Kart son ödeme hatırlatması `AccountService.syncDueReminder` (MONTHLY, due_day−1 günü 10:00).

İşlem-hesap kuralı: hesaplı işlemin para birimi = hesabın para birimi (formda hesap seçilince para birimi kilitlenir); altın işlemleri hesapsız (`account_id` NULL). Arşivlenmiş hesabın eski işlemi düzenlenirken o hesap seçici listesine eklenir.

Hesap bakiyesi **saklanmaz**, hesaplanır (`AccountService` `BALANCE_SQL`): `opening_balance + Σgelir − Σgider + Σtransfer giriş(to_amount) − Σtransfer çıkış(amount) − Σyatırım alımı(q×p) + Σyatırım satışı(q×p)`, silinmişler hariç.

Yatırımlar: pozisyon/ortalama maliyet `investment_transactions`'tan hesaplanır (`investmentCalc.computeHoldings`, ortalama maliyet yöntemi). Değerleme `rates.buying` ile (K7). Kurlar `RateService`: önbellek 30 dk taze; Truncgil başarısızsa yedek kaynak yalnız Truncgil fiyatı 24 saatten eski varlıkları günceller. Kredi kartı borcu = negatif bakiye (UI pozitif "borç" gösterir). Bakiye düzeltme = `opening_balance`'ı farkla kaydırma. Hesaplar silinmez, arşivlenir.

Borç nakit akışı: `DebtsService.addPayment(id, amount, accountId?)` ödenen tutar kadar işlem ekler; kalanın tamamı girilirse borç kapanır ("Ödendi İşaretle/Tahsil Et" ödeme modalını kalanla dolu açar; ayrı `settleDebt` yok) (OWE -> EXPENSE `cat_debt`, RECEIVABLE -> INCOME `cat_debt_collection`, not: "<kişi> · borç ödemesi/alacak tahsilatı", `debt_id`). `debt_id`'li işlem Gelir/Gider ekranında düzenlenmez; silmek = `revertPayment` (işlem soft-delete + borç `remaining_amount` geri, yeniden açılır).

Varsayılan kategoriler `db.ts` `DEFAULT_CATEGORIES` (sabit id'ler, Ionicons adları); her açılışta `INSERT OR IGNORE`. Kategori **silinmez**, `is_archived = 1` yapılır.

Migration: `src/core/database/migrations.ts` -> `MIGRATIONS[i]` sürümü i'den i+1'e çıkarır; her biri sürüm artışıyla birlikte tek transaction'da çalışır. `initDatabase` sırası: `PRAGMA foreign_keys = ON` -> `runMigrations` -> seed. Uygulamadan yeni bir DB sürümüyle karşılaşılırsa hata fırlatır.
- Şema değişikliği = listeye **yeni** migration ekle; yayınlanmış migration'ı asla düzenleme.
- Saf modüllerin (uzantısız/klasör import'lu) testi: `npx --yes tsx@4.19.2 test.mts` ve test dosyasında `import * as ns from '...'; const m = (ns as any).default ?? ns;` (proje CJS sayılıyor).
- Test yöntemi: `migrations.ts` yalnızca `import type` kullanır; Node 25'te `node --experimental-strip-types` + `node:sqlite` shim ile çalıştırılabilir (örnek: v0 sahte DB, boş DB, cihaz kopyası). Cihaz DB kopyası: `adb exec-out run-as com.shambaiia.Mizan cat files/SQLite/mizan.db > x.db` (kişisel veri: işten sonra sil).

Aylık sorgular `date LIKE 'YYYY-MM%'` ile yapılıyor. Para birimleri arası çevrim yok; özetler `(currency_code, gold_type)` bazında gruplanıyor.

## Mimari notlar / konvansiyonlar

- Servisler düz obje (`XService = { fn: async () => ... }`), her fonksiyon `getDB()` çağırır.
- Ekranlar veriyi `useFocusEffect` ile her odaklanmada yeniden yükler; global state yok.
- Ekranlar arasında `CURRENCY_SYMBOLS`, `GOLD_LABELS`, tutar formatlama kopyalanmış (4 dosya, küçük farklarla).
- Bildirime tıklayınca `data.screen` ile `navigationRef.navigate` çağrılır.
- Kullanıcı mesajları `AppAlert.alert` ile (native `Alert` kullanılmaz).
- Temalı ekran deseni: `const { colors } = useTheme(); const styles = createStyles(colors);` + dosya sonunda `createStyles = (colors: ThemeColors) => StyleSheet.create(...)`.
- Platform tuzakları: `DateTimePicker` `mode="datetime"` Android'de yok (çöker) -> `pickDateTimeAndroid`. `expo-file-system` eski API'si (`documentDirectory`, `EncodingType`, `read/writeAsStringAsync`) `expo-file-system/legacy`'den import edilir. Hataları gizleyen `as any` kullanma.
- Hata ayıklama: `adb logcat -d -s ReactNativeJS:V` JS log/hatalarını gösterir (çok adımlı düzenleme sırasında Fast Refresh ara durumlarda `TransformError`/`doesn't exist` loglayabilir; zaman damgasına bak, `tsc` temizse ve ekranda hata yoksa geçicidir. Telefon açıkken ara durumda hata ekranı çıkmasın diye düzenleme sırası: önce import/yeni tanım ekle, sonra kullanımı değiştir, eski kodu en son sil); uygulamayı yeniden başlatma: `adb shell am force-stop com.shambaiia.Mizan` + `adb shell monkey -p com.shambaiia.Mizan -c android.intent.category.LAUNCHER 1`.
- Cihaz doğrulaması: `adb exec-out screencap -p > scratchpad/x.png` ile ekran görüntüsü alınıp okunabilir; telefon kullanıcının elindeyse uygulamayı uzaktan sürmeden önce sor.
