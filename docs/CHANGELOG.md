# Geliştirme Günlüğü

En yeni kayıt en üstte. Her kayıt: ne yapıldı, neden, dosyalar, doğrulama.

## 2026-12-02 — Yatırım alış/satışları İşlemler, Özet ve raporda (K14)

- **Neden (kullanıcı):** Varlıklar'dan girilen altın/gümüş/döviz alışı Özet'te ve İşlemler'de görünmüyordu; "kıymetli maden alış/satışı" olarak görünmesi istendi.
- **Karar (K14, varsayılan, kullanıcıya bildirildi):** Yatırım alış/satışı gelir/gider değildir (para varlığa dönüşür, net varlık değişmez); ayrı bir tür olarak gösterilir, "Bu ayın neti" ve Gelir/Gider toplamları değişmez.
- **Ne:** `InvestmentService.getMonthly` + `InvestmentRecord` tipi. `TransactionsScreen`: "Yatırım" filtresi, "Tümü" listesinde yatırım satırları ("Gram altın alışı · 2 gr · Banka", dokun = yatırım detayı), üstte "Yatırım −X" net. `DashboardScreen`: hero kartta "Altın/gümüş/döviz: alış X · satış Y" satırı (dokun = Varlıklar). Excel: Özet'te "YATIRIMLAR" bölümü (varlık başına alış/satış/net), İşlemler sayfasında "Yatırım alışı/satışı" satırları ("Gelir/gider değil").
- **Doğrulama:** `tsc` temiz; Node: rapor yatırım bölümü (gram altın 8000/2100/5900, dolar 4200), TL özet satırı değişmedi (gelir 30000, gider 0). Cihaz testi kullanıcıda.

## 2026-12-02 — Aylık Excel raporu ve Özet'ten hızlı kayıt

- **Neden (kullanıcı):** (1) ay sonu muhasebesi için gelir/gider raporu, neye ne harcandığı, sonraki aya devir; (2) Özet'teki Gelir/Gider kutuları tıklanınca doğrudan yeni kayıt formu.
- **Rapor:** `xlsx` 0.18.5 (saf JS, native değil -> OTA ile gider; yalnız yazma kullanılır). `core/utils/report.ts` (saf `buildMonthlyReport`: **Özet** sayfası = birim başına gelir/gider/net, giderler ve gelirler kategoriye göre tutar+pay, "Sonraki aya devreden / açık durum"; **İşlemler** sayfası = tarih, tür, kategori, açıklama, hesap, birim, tutar (gider eksi, sütun toplamı net), durum: Taksit i/N, Kart ödemesi, Borç ödemesi). `core/services/ReportService.ts` (`exportMonth`: verileri toplar, `.xlsx` base64 yazar, paylaşım penceresi). Devir: hesap bakiyeleri, kart (toplam kalan / ay sonuna kadar ödenecek / sonraki aylara kalan, `getCardDues(ay sonu)`), açık borç/alacak. İşlemler ekranında ay seçicinin yanında indirme düğmesi (seçili ay).
- **Hızlı kayıt:** Özet'te Gelir ve Gider kutuları `Touchable` (+ simgesi); `navigate('Transactions', { newType, requestId })`; `TransactionsScreen` parametreyi tüketip formu açar (`setParams` ile sıfırlar, geri dönüşte tekrar açılmaz).
- **Doğrulama:** `tsc` temiz; Node: rapor içeriği (net 21.000 TL, kategori payları %66,7/%33,3, altın ayrı birim, işlemler sütunu toplamı = net); `xlsx` yaz -> oku turu. Cihaz testi kullanıcıda.

## 2026-11-24 — Kartlı giderlerin Kart sekmesine taşınması

- **Neden (kullanıcı):** Kredi kartı seçili her gider Borçlar > Kart ile bütünleşsin, kart faturası vadesinde oradan ödensin; sıradan gider olarak girilmiş kart işlemleri tek çekim olarak Kart'a aktarılabilsin.
- **Değerlendirme:** Yeni kartlı giderler K12'den beri zaten tek çekim plan. Açıkta kalan: K12 öncesi kart giderleri, düzenlenip karta alınan gider, kartla borç ödemesi. Eski kayıtları otomatik taşımak riskli (transferle ödenmişler bilinemez, iki kez ödenir), bu yüzden kayıt kayıt ve onaylı.
- **Ne:** `InstallmentService.convertExpenseToCardPurchase` (gider soft-delete + 1 taksitlik ödenmemiş plan, vade `statementDueDate`, hatırlatma iptal; kart borcu değişmez). Kart detayında eski kart giderine dokun = "Kart Sekmesine Taşı / Sil". `TransactionForm` düzenlemede kartlı gider kaydedilince "Kart sekmesine taşınsın mı?" (Taşı / Taşıma). `DebtsScreen` borç ödemesinde kredi kartları listelenmez.
- **Doğrulama:** `tsc` temiz; Node: taşıma öncesi/sonrası kart borcu −750, vade 20.11 -> 25.12.2026, gider raporlardan çıkar. Cihaz testi kullanıcıda.

## 2026-11-18 — Kart hareketlerinde önceden ödenmiş taksitler

- **Belirti (kullanıcı):** "Daha önce ödenmiş taksit" girilen plan, Varlıklar > kart hareketlerinde ödenmiş görünmüyordu (önceden ödenenler harcama tutarından sessizce düşülüyordu).
- **Ne:** `CARD_PURCHASE` artık planın tam tutarı (yalnız gideri kartın kendisinde olan eski taksitler hariç); yeni `CARD_PREPAID` satırı "N taksit önceden ödendi +tutar" (tarih: son önceden ödenen vade). Plan tarihi yoksa `first_date`. NULL hesaplı ("Hesapsız") ödemeler `COALESCE` ile doğru ayrılıyor.
- **Doğrulama:** `tsc` temiz; Node: hareketler toplamı = bakiye (−1500), Telefon planı −300 / önceden ödendi +100 / ödeme +100.

## 2026-11-18 — Taksit durumu düzeltme ve kart detayından silme

- **Neden (kullanıcı):** Uygulamadan önce 4 taksiti ödenmiş bir planda yalnız 5. taksit ödenmiş görünüyordu (plan "Daha önce ödenmiş taksit" alanından önce girilmişti); güncellemeden önce girilmiş bir kayıt silinemiyordu. Telefondaki veri (release APK) dışarıdan okunamadığı için düzeltme uygulama içine araç olarak eklendi.
- **Ne:** `InstallmentService.markPaidBefore` / `markUnpaid` (gidersiz "önceden ödendi"). `InstallmentPlanModal`: her taksit satırı dokunulabilir — ödenmemiş: "Önceden Ödendi"; gidersiz ödenmiş: "Ödenmedi olarak işaretle"; giderli: ödemeyi geri al. `getAccountMovements` `plan_id` sütunu (TX'te `installment_plan_id`). `AccountDetailScreen`: plana ait satır (kart harcaması, kart ödemesi, eski usul taksit gideri) = plan ekranı; planı silinmiş artık kayıt ve diğer gelir/gider = "Sil" (borç ödemesiyse geri alma).
- **Doğrulama:** `tsc` temiz; hareket testi (bakiye = hareketler toplamı) yeni sütunla tekrar geçti. Cihaz testi kullanıcıda.

## 2026-11-18 — Kart detayı: borç dökümü ve kart hareketleri (BUG-26)

- **Belirti (kullanıcı):** Varlıklar > kart detayında "Kart borcu" Aralık'ta ödenecek harcamayı da içeriyordu ve hareketlerdeki tutarlarla tutmuyordu.
- **Teşhis:** Borç (= −bakiye) doğru hesaplanıyordu: açılış borcu + karttaki eski usul giderler − karta transferler + Kart sekmesindeki tüm ödenmemişler (K10 varsayımı: kalan toplam borç). Ama (1) hareketler yalnız eski usul giderleri/transferleri gösteriyordu; yeni kart harcamaları ve "Öde" ödemeleri (giderleri banka hesabında) görünmüyordu, (2) dönem ayrımı yoktu, (3) kart formundaki "Güncel Borç" Kart sekmesine girilen harcamalarla iki kez sayılabiliyordu.
- **Ne:** `TransferService.getAccountMovements` yeni satır türleri: `OPENING` (açılış/düzeltme), `CARD_PURCHASE` (plan; önceden ödenmiş ve gideri kartın kendisinde olan eski taksitler hariç), `CARD_PAYMENT` (başka hesaptan "Öde", borcu düşürür). `AccountDetailScreen`: "Toplam kalan borç" + "Bu ekstre · son ödeme 25.11" (= borç − sonraki aylar) + "Sonraki aylar"; satırlarda "Tek çekim · 25.12.2026 ödenecek", "1/3 ödendi · sonraki …", "2. taksit ödemesi · Banka". `InstallmentService.getCardDues`. `AccountForm` kartta "Diğer Borç": Kart sekmesindeki ödenmemişler hariç gösterilir ve kayıtta otomatik eklenir.
- **Doğrulama:** `tsc` temiz. Node (açılış −1000, eski gider 200, transfer 300, tek çekim 500, 3×100 taksit: 1 önceden ödendi, 1 bankadan ödendi): bakiye −1500, hareketler toplamı −1500, ekstre 900 / sonraki 600, banka 4600. Cihaz testi kullanıcıda.

## 2026-11-18 — Hesap makinesi, kart ekstresi (K12), profiller (K13)

- **Neden (kullanıcı):** (1) uygulama içi pratik hesap makinesi; (2) birincil/ikincil gibi ayrı profiller; (3) hesap kesimden sonra yapılan kart harcaması sonraki ay ödenecek görünsün. Sorulan iki karar: profiller tamamen ayrı veri; tek çekim kart harcaması taksit gibi "Öde" ile gider.
- **Hesap makinesi:** `core/utils/calc.ts` (saf: `pressKey`, `evaluate` × ÷ önceliği, `%`, virgül, sıfıra bölme null, `toExpression`), `components/Calculator.tsx` (alttan açılır, `Calculator.open`), `HeaderActions` (tüm sekme başlıkları), `TransactionForm` tutar alanında hesap makinesi düğmesi ("Tutara Aktar"). `App.tsx` artık `SafeAreaProvider` ile sarılı.
- **Kart ekstresi:** Migration **v8** (`installment_plans` yeniden kuruldu: sayı 1–36, `purchase_date`). `installmentCalc.statementDueDate`; `InstallmentService` `payDue`, `getDueByCard`, ortak `payRows` (kaynak hesap kontrolü tek yerde), `createPlan` 1 taksite izin, `purchase_date`. `TransactionForm`: kartla tek çekim de plan; tarih alanı = alışveriş tarihi (eski plan + ödenmiş taksitte "N. Taksit Tarihi"), altında "Hesap kesim günü 15: bu harcama 25.12.2026 tarihinde ödenecek". Borçlar sekmesi "Taksitler" -> **Kart**: "Bu ay ödenecek kart borcu", **Ekstreyi Öde** (`CardPaymentModal`), tek çekim satırları, "Ödenenler" katlanır. İşlemler'de "Kart ödemesi" etiketi. Yedek `purchase_date` içerir.
- **Profiller:** `core/profile/profiles.ts`, `ProfileContext.tsx`, `components/ProfileSwitcher.tsx`; `db.ts` `selectDatabase`/`deleteDatabaseFile`; `App.tsx` `ProfileProvider` + `AppContent` (bildirimden profile geçiş). `NotificationService` `profileId` + profil adı; `cancelAll` -> `cancelProfile`. Ayarlar > Profil; veri silme metni profile özel.
- **Doğrulama:** `tsc` temiz. Node: hesap makinesi 12 senaryo; `statementDueDate` 12 senaryo (kesim 15/son 25, kesim 28/son 7, ay sonu 31, yalnız son ödeme, hiçbiri); v8 migration (sürüm 8, taksitler korundu, `foreign_key_check` temiz, 1 taksit kabul, 0 ret, FK hâlâ zorunlu, `purchase_date`). Cihaz testi kullanıcıda. Yalnız JS: `eas update` ile yayınlanabilir.

## 2026-11-12 — Serbest taksit sayısı

- **Neden (kullanıcı):** Taksit sayısı yalnız 2/3/4/6/9/12'den seçilebiliyordu; 24 vb. girilmek istendi.
- **Ne:** `TransactionForm`: "Taksit Sayısı (ay)" sayı alanı (2–36, `installment_plans` CHECK sınırı) + hızlı seçim 3/6/9/12/18/24; geçersizse ipucu ve kayıtta uyarı (`parseInstallmentCount`). Yalnız JS: `eas update` ile yayınlanabilir.
- **Doğrulama:** `tsc` temiz. Cihaz testi kullanıcıda.

## 2026-11-12 — Uzaktan güncelleme (K11) ve 1.0.1

- **Neden:** Kullanıcı 1.0.0 APK'yı (EAS build `10499097`, versionCode 2, commit `7650c76`) kurmuş; güncellemelerin herkese elle APK kurdurmadan ulaşması istendi.
- **Ne:** `expo-updates` ~29.0.20; `app.json` `version` 1.0.1, `runtimeVersion: { policy: appVersion }`, `updates.url` (u.expo.dev/projectId); `eas.json` `preview.channel = preview`, `production.channel = production`. Bu APK herkese bir kez elle kurulacak; sonraki JS değişiklikleri `eas update` ile gider.
- **Doğrulama:** `expo-doctor` 17/18 (kalan: bilinen SDK patch farkları). Derleme kullanıcıda.

## 2026-11-12 — Taksit ödeme modeli (K10, FEAT-07)

- **Neden (kullanıcı):** 4 taksiti ödenmiş eski bir alışveriş girilince taksitler hemen gider oldu, ödenmiş taksitler kart borcunda kaldı; taksitin "Taksit Öde" ile gidere işlenmesi ve sonraki taksitlerin önceden ödenebilmesi istendi. A/B seçenekleri sunuldu, kullanıcı A'yı seçti.
- **Ne:** Migration **v7** (`installments`, eski plan giderlerinin dönüşümü). `InstallmentService` yeniden: `createPlan(paid_count, next_due_date)`, `payInstallments`, `revertPayment`, `getInstallments`; `getPlans`/`getMonthlyTotals` taksit tablosundan. `BALANCE_SQL` ödenmemiş taksitleri kart borcuna ekler. Yeni `InstallmentPlanModal` (Taksit Öde stepper, kaynak hesap, taksit listesi, geri alma, planı sil). `InstallmentsPanel`: bu ay ödenecek, sıradaki taksit, gecikti, "Öde". `TransactionForm`: "Daha Önce Ödenmiş Taksit", "N. Taksit Tarihi", kartın son ödeme gününe göre tarih önerisi (`installmentCalc.nextDueDate`). `TransactionsScreen`: taksit kaydını silmek = ödemeyi geri almak. `TransferForm` kart hedefinde çift düşme uyarısı. Yedek: `installments` dışa/içe aktarılır, doğrulanır; eski yedeklerde v7 dönüşümü (`convertLegacyInstallments`). `deleteAllUserData` installments'ı plan'dan önce siler.
- **Doğrulama:** `tsc` temiz. Node (`node:sqlite`, FK açık): v7 sürüm; 12 taksitli eski plan dönüşümünde kart bakiyesi değişmedi (−12.000), 5 ödenmiş/7 ödenmemiş, gelecek giderler silindi; 2 taksit bankadan ödenince kart −10.000, banka 48.000; geri alma kart −11.000, banka 49.000; plan özeti (6 ödendi, kalan 6.000, sıradaki 7); tümünü sil; `nextDueDate` (25'i, ay geçişi, 31 -> 30 Kasım), tarih geri sayımı. Cihaz testi kullanıcıda.

## 2026-10-30 — BUG-25: diyalog düğme taşması

- Dışa aktarma diyaloğunda (3 düğme) düğmeler kartın dışına taşıyordu (ekran görüntüsüyle görüldü). `AppDialog`: `flex: 1` yalnız yan yana dizilimde. `tsc` temiz; kullanıcı doğruladı.

## 2026-10-30 — BUG-24: yedek dosyası seçilemiyor

- **Belirti (kullanıcı):** WhatsApp'a gönderilen yedek, içe aktarmada seçilemedi.
- **Ne:** `BackupService.importData` seçici `type: '*/*'`. `exportData(target)`: `'device'` = `StorageAccessFramework` ile kullanıcının seçtiği klasöre `mizan-backup-YYYY-MM-DD.json` (Android 11+ İndirilenler kökünü vermez, alt klasör gerekir), `'share'` = eski paylaşım. Ayarlar: Android'de "Cihaza Kaydet / Paylaş / İptal" diyaloğu, kayıtta başarı mesajı; hata başlığı "Dışa aktarılamadı".
- **Doğrulama:** `tsc` temiz. Cihaz testi kullanıcıda. Native değişiklik yok (expo-file-system/legacy SAF zaten var).

## 2026-10-30 — BUG-23: veri silme FK hatası

- **Belirti (kullanıcı):** Ayarlar > Tüm Verileri Sil hata veriyor. logcat: `FOREIGN KEY constraint failed` (`Failed to clear data`).
- **Sebep:** `DELETE FROM categories`, `installment_plans`'tan önceydi (plan -> kategori FK'si). Aynı sıra `BackupService.importData`'da da vardı.
- **Düzeltme:** `db.ts` `deleteAllUserData()` (transactions, installment_plans, investment_transactions, transfers, debts, categories, accounts); `clearAllData` ve içe aktarma bunu çağırır.
- **Doğrulama:** `tsc` temiz; Node (`node:sqlite`, FK açık, plan+transfer+yatırım+borç verisi): eski sıra FK hatası, yeni sıra OK. Cihaz testi kullanıcıda.

## 2026-10-30 — Derleme öncesi kontrol (`expo-doctor`)

- `assets/icon|adaptive-icon|splash.png` aslında JPEG'di -> aynı piksellerle gerçek PNG'ye çevrildi. `expo-font` doğrudan bağımlılık (vector-icons peer'i; config plugin app.json'a eklendi).
- Bilerek bırakılan: SDK patch sürüm farkları (expo 54.0.33, expo-crypto/file-system/notifications) ve `react-native-svg` 15.15.2. Kullanıcının test ettiği sürümler bunlar; güncellemek native kodu değiştirir. Commit `c340556` (iş) + `820f957` (bu düzeltmeler).

## 2026-10-30 — Yayın öncesi tamamlama (kullanıcı: font hariç tüm öneriler + APK)

- **Kategori yönetimi:** `screens/CategoriesScreen` (Ayarlar > Kategoriler; Gider/Gelir, aktif + "Arşivlenenler"), `CategoryForm` (ad, 12 renk, 32 Ionicons simge, canlı önizleme, arşivle/geri al). `CategoryService`: `getAllCategories`, `addCategory`, `updateCategory`, `setArchived`, `SYSTEM_CATEGORY_IDS` (borç kategorileri arşivlenemez); `getCategories(type, includeId)` düzenlenen kaydın arşivli kategorisini gösterir. Seçenekler `options.ts` (`CATEGORY_ICONS`, `CATEGORY_COLORS`: kullanıcı verisi, tema token'ı değil).
- **Yedek güvenliği (BUG-11):** `core/services/backupValidation.ts` (saf `parseBackup`, `BackupFormatError`); `BackupService.importData` `withTransactionAsync`, hata -> rollback + kullanıcı mesajı, içe aktarmada `seedCategories` (db.ts'ten export). `clearAllData` transaction içinde. Ayarlar hata başlığı "İçe aktarılamadı".
- **Borç geçmişi (FEAT-06):** `DebtsService.getDebt/getSettledDebts/getPayments`, `DebtPayment` tipi, `DebtHistoryModal`; `DebtsScreen` "Geçmiş" bağlantısı, düzenleme modalında "Ödeme Geçmişi", "Kapanan kayıtlar (N)" altbilgisi.
- **BUG-22:** kart hatırlatma günü ≤ 28. **TD-10:** `NotificationService.schedulePaymentReminder`. **TD-01/BUG-12:** `DebtsScreen` `formatMoney`. **TD-04:** `components/Touchable` + tüm `TouchableOpacity` göçü (script ile, 13 dosya), Ayarlar Pressable, Borçlar kart butonları 44dp.
- **Dağıtım:** `eas.json` preview = APK + autoIncrement; `expo-constants` doğrudan bağımlılık (zaten native'de vardı, rebuild gerekmez), Ayarlar sürüm metni `Constants.expoConfig.version`.
- **Doğrulama:** `tsc` temiz; tsx `parseBackup` 5 senaryo (JSON değil, başka uygulama, eski yedek, bozuk alan, tablo tipi yanlış). Cihaz testi kullanıcıda.

## 2026-10-30 — Faz 7: Net varlık

- **Ne:** `features/accounts/netWorthCalc.ts` (saf `computeNetWorth`): hesaplar (pozitif bakiye = varlık, negatif = kart borcu), yatırımlar (miktar × alış), açık alacak ve borçlar; USD/EUR/altın bugünkü **alış** kuruyla TL'ye (K7). Kuru olmayan kalem toplama eklenmez, `missingRates`'te listelenir. `NetWorthCard` (toplam, oransal yığılmış çubuk, kalem satırları: dokun = Varlıklar/Borçlar, Pressable + ripple). `DashboardScreen`: hero kartın altında "Net varlık" bölümü; önce önbellek kurlarıyla, sonra `RateService.getRates()` ile yeniden hesaplanır (ay seçiminden bağımsız).
- **Neden:** FEAT-04; BUG-09'un kalan kısmı (gerçek varlık).
- **Doğrulama:** `tsc` temiz; tsx: 10.000 TL + 100 USD×40 + kart −12.000 + 2 gr altın×5000,123 -> toplam 12.000,25, eksik kur "Çeyrek altın, Euro". Cihaz testi kullanıcıda (kullanıcı: testleri kendisi yapacak).
- Ayrıca koyu tema rev. 2 kullanıcı onayıyla commit'lendi (`ee56981`).

## 2026-10-29 — Koyu tema rev. 2: antrasit katmanlar + gradyanlı hero kartlar

- **Neden:** Kullanıcı: açık tema güzel, koyu tema "çok boğuk"; gradyan serbest, yeşil-beyaz hissi.
- **Teşhis:** Eski koyu tema zemin/kart/kenarlık hepsi doygun yeşil-siyah; katman parlaklık farkı çok küçüktü.
- **Ne:** `colors.ts` koyu palet (`#0C1210 / #151C19 / #1E2723`, yazı `#F1F7F4`); her iki temaya `hero*` token'ları (açıkta mevcut beyaz kart değerleri -> açık tema görsel olarak değişmedi). Yeni `components/HeroCard.tsx` (LinearGradient). Genel Bakış ana kartı, Varlıklar özet kartı, Taksitler özet kartı HeroCard'a geçti; ilerleme çubuğu `heroTrack/heroFill`.
- **Doğrulama:** Kontrast script'i: koyu tabanda tüm metin token'ları ≥4.5; gradyanın 3 noktasında beyaz 6,6–12,6, ikincil 5,4–10, iç kutuda ikincil ≥4,6 (ilk denemede `#047857` ucu 4,05'ti -> gradyan koyulaştırıldı, ikincil opaklık %90). `tsc` temiz. Cihaz: açık Genel Bakış (değişmemiş), koyu Genel Bakış ve Varlıklar ekran görüntüleri; tema kullanıcının seçimine (Açık) geri alındı.

## 2026-10-29 — Faz 6: Kredi kartı taksitleri ve son ödeme hatırlatması

- **Ne:** Migration **v6**; `installmentCalc.ts` (saf), `InstallmentService`, `InstallmentsPanel`; `TransactionForm` taksit modu (+ `presetInstallment`); `DebtsScreen` üçüncü sekme "Taksitler" + FAB taksitli alışveriş; `TransactionsScreen` "Taksit i/N" etiketi, plan silme; `TransactionService` plan join; yedek/silme `installment_plans` ve yeni sütunları kapsıyor. 6b: `NotificationService.scheduleMonthly`, `AccountService.syncDueReminder` (ekle/güncelle/arşivle) + `rescheduleDueReminders` (içe aktarma). `AccountPicker` seçili çipi görünür alana kaydırıyor (önseçili kart ekran dışında kalıyordu).
- **Doğrulama:** `tsc` temiz. Node: tarih kırpma (31 Oca -> 28/29 Şub), bölme (1000/3, 12999,99/12 kuruşu kuruşuna), v6 migration, plan özeti (2/3 ödendi, kalan 333,34, sonraki 15.11), kart bakiyesi −1000, taksit sayısı 1 reddi. Cihaz (adb ile, test verisi): TestKart oluşturuldu; Taksitler > + -> 12.000 ₺ / 12 taksit / Market -> panel "1/12, bu ay 1.000, kalan 11.000, sonraki 28.11.2026"; Varlıklar kart borcu 12.000; İşlemler "Taksit 1/12". Son ödeme günü 25 -> `dumpsys alarm`: `origWhen=2026-11-24 10:00`, `exactAllowReason=policy_permission`.
- **Not:** Bir ara yayınlanmış v5 migration'ına yorum satırı eklendi ve hemen geri alındı (dosya diff'i temiz). Birkaç düzenlemede yine "önce tanım" sırası çiğnendi.

## 2026-10-28 — Zümrüt tema (kullanıcı isteği) + Ayarlar düzeni

- **Neden:** Kullanıcı: göze hoş gelen, kullanmaya teşvik eden bir tema; Kuveyt Türk yeşili hissi (logo da yeşil). Banka rengi birebir alınmadı.
- **Süreç:** `ui-ux-pro-max` renk araması (2 sorgu) yeşil-primary finans paleti döndürmedi -> skill'in kâr yeşili ve 4.5:1 kuralından elle palet; kontrast script'iyle (WCAG formülü) açık temada 6 token ayarlandı, sonuç tüm metin token'ları ≥4.5.
- **Ne:** `colors.ts` yeni palet + `readableTextOn(bg)`; renkli zemin üstü yazılar buna geçti (SegmentedControl, AppDialog, TransactionForm/InvestmentForm kaydet, InvestmentDetail Al/Sat, Ayarlar sil). Koyu temada `primary` parlak zümrüt, `onPrimary` koyu. `app.json` splash `#047857`.
- **Bulunan hatalar:** BUG-21 (koyu temada parlak çiplerde beyaz yazı 1.7–2.3:1) ve BUG-20 (Ayarlar alt bilgisi butonla çakışıyor; önce `marginTop: auto` denendi, içerik ekrandan uzun olduğundan görünmez kaldı -> `ScrollView`).
- **Doğrulama:** `tsc` temiz; `readableTextOn` 7 renk testi; cihazda açık (Genel Bakış, Yeni Gider, Ayarlar) ve koyu (Genel Bakış, Yeni Gider) ekran görüntüleri; tema kullanıcının seçimine (Açık) geri alındı.

## 2026-10-28 — Faz 5b: Yatırım detayı

- `screens/InvestmentDetailScreen.tsx` + RootNavigator "InvestmentDetail"; `TransferService.getAccountMovements` üçüncü UNION (`investment_transactions`, `asset`/`side` sütunları); `AccountDetailScreen` yatırım satırları; `InvestmentsSection` pozisyona dokun = detay, tamamı satılmış pozisyonlar listesi.
- Doğrulama: Node hareket sorgusu (yatırım satırı −21000, sıra); cihazda Dolar detayı (100 USD, maliyet 4.935, değer 4.976, +41,10) ekran görüntüsü. Commit `2b72a47`.
- Kullanıcı: telefondaki veriler test verisi, değiştirilebilir (gerçek kullanıma geçmeden sıfırlanacak).

## 2026-10-28 — Faz 5a: Yatırımlar ve canlı kurlar

- **API doğrulaması:** Truncgil v4 tüm 7 varlığı sayısal veriyor (v3 ile aynı değerler); v4'te JPY 100× hatalı (kullanmıyoruz). fawazahmed0 yedek çalışıyor (gram altın ~%1 düşük, piyasa primi yok). İnternet izni manifestte var.
- **Ne:**
  - Migration **v5**: `investment_transactions` (CHECK'li varlık/yön, quantity>0, FK hesap), `rates`.
  - `features/accounts/investmentAssets.ts`, `investmentCalc.ts` (saf), `services/RateService.ts`, `services/InvestmentService.ts`, `components/InvestmentForm.tsx`, `components/InvestmentsSection.tsx`; `AssetsScreen` yer tutucusu yerine bölüm.
  - `AccountService.BALANCE_SQL` yatırım alım/satımını dahil ediyor. Yedek ve `clearAllData` `investment_transactions`'ı kapsıyor (FK sırası: hesaplardan önce).
- **Cihazda bulunan sorun:** Truncgil isteği telefonda `JSON Parse error: Unexpected end of input` verdi; curl ile 15 istekte 8'i yanıtsız (aralıklı). Ayrıca yanıt `Cache-Control: max-age=315360000`. Düzeltme: 3 deneme (0,8 sn / 1,6 sn bekleme), `?_=<zaman>` + `Cache-Control: no-cache`, yedek kaynak taze Truncgil fiyatını ezmez, ekran önce önbelleği gösterir.
- **Doğrulama:** `tsc` temiz; tsx: ortalama maliyet (6200), gerçekleşen K/Z (4800), 0,1+0,2−0,3 gr = 0, gerçek API JSON'undan 7/4 varlık ayrıştırma, bozuk JSON -> boş. Node: v5 migration, bakiye 100000−60000+26000=66000 (silinmiş hariç), geçersiz varlık/0 miktar reddi. Cihaz: önce yedek kaynak (yaklaşık etiketiyle), Yenile sonrası Truncgil'den 7 fiyat ekran görüntüsüyle doğrulandı.
- **Not:** İki düzenlemede yine "önce tanım, sonra kullanım" sırası çiğnendi (kısa süreli hata ekranı olabilir).

## 2026-10-28 — Faz 4b-2: Transfer ve hesap detayı

- **Ne:**
  - Tipler `CreateTransferDTO`, `AccountMovement`.
  - `features/accounts/services/TransferService.ts`: `addTransfer` (aynı hesap ve ≤0 red), `deleteTransfer` (soft), `getAccountMovements` (işlemler + transferler `UNION ALL`, yön ve karşı hesap adıyla).
  - `features/accounts/components/TransferForm.tsx`: Nereden/Nereye (AccountPicker), kaynak bakiye/kart borcu ipucu, hedef kartsa "kart borcu ödemesi", farklı para biriminde "Çıkan"/"Giren" tutar, tarih, not.
  - `screens/AccountDetailScreen.tsx` + RootNavigator "AccountDetail": bakiye kartı (kartta limit/kullanılabilir/kesim/son ödeme), Transfer (≥2 hesap) ve Düzenle, hareket listesi; transfere dokun = sil onayı; işleme dokun = "İşlemler'den düzenleyin" bilgisi. Arşivlenince geri döner.
  - `AssetsScreen`: karta dokun = detay, basılı tut = düzenle; ≥2 hesapta "Transfer" butonu.
- **Bulunan hata (test sırasında, yayından önce):** hareket sorgusunda `ORDER BY` UNION'da takma adsız sütunu eşleyemedi (`2nd ORDER BY term does not match`); `AS` eklendi.
- **Doğrulama:** `tsc` temiz; Node: hareket sorgusu (silinmiş transfer gizli, sıra, yön, TL→USD 3500/100). Cihaz: Varlıklar ve "Kuveyt" detay ekranı (bakiye −20, Faturalar hareketi) ekran görüntüsüyle doğrulandı.

## 2026-10-28 — Faz 4b-1: İşlemlerde ve borç ödemesinde hesap

- **Ne:**
  - `CreateIncomeDTO.account_id`; `IncomeService`/`ExpenseService` add+update `account_id` yazar; `TransactionService` `accounts` join (`account_name`).
  - Yeni `components/AccountPicker.tsx` (mevcut klasör; Metro yeni-klasör sorunu yaşanmasın diye).
  - `TransactionForm`: "Hangi hesaptan/hesaba?" seçici (Hesapsız + hesaplar); hesap seçilince para birimi hesabınki olur ve kilitlenir; altında hesap yok; arşivli hesabın eski işlemi düzenlenebilir.
  - `TransactionsScreen` meta satırında hesap adı.
  - Borçlar: `addPayment(id, amount, accountId)`; ödeme modalı başlığı "Ödeme Yap"/"Tahsilat Al", aynı para birimindeki hesaplardan seçim; "Ödendi İşaretle/Tahsil Et" modalı kalan tutarla açar. `handleSettle` ve kullanılmayan `DebtsService.settleDebt` kaldırıldı.
- **Doğrulama:** `tsc` temiz; cihazda yeni hata yok. Akış kullanıcı testi bekliyor.

## 2026-10-27 — Faz 4a: Hesaplar ve Varlıklar sekmesi

- **Ne:**
  - Migration **v4**: `accounts` (TRY/USD/EUR; CHECK'li), `transfers` (FK'li, `amount`/`to_amount`), `transactions.account_id` + index.
  - `features/accounts/services/AccountService.ts`: bakiye SQL'de hesaplanır (saklanmaz), `roundAmount`; `updateAccount` "güncel bakiye" alır ve `opening_balance`'ı farkla kaydırır; `archiveAccount`.
  - `features/accounts/components/AccountForm.tsx`: ad, tür (Banka/Nakit/Kredi Kartı), para birimi (yalnız yeni hesapta), güncel bakiye (0 ve eksi kabul) / kartta güncel borç, limit, kesim ve son ödeme günü, arşivle.
  - `screens/AssetsScreen.tsx` + TabNavigator "Varlıklar" (wallet ikonu): para birimi başına net, hesap kartları, yatırımlar yer tutucusu.
  - `BackupService` ve `clearAllData` yeni tabloları kapsıyor; eski yedeklerde `accounts`/`transfers` yoksa boş kabul.
- **Doğrulama:** `tsc` temiz; Node (gerçek `BALANCE_SQL` kaynak dosyadan okunarak): v4, banka 200 / nakit 100 / kart −1300 (silinmiş işlem hariç), transfer FK ve GOLD hesap reddi. Cihaz: `Database migrated to v4`.
- **Sorun:** Metro yeni `src/features/accounts/` klasörünü görmedi (`UnableToResolveError`); `touch` yetmedi -> Metro yeniden başlatılmalı (`npx expo start -c`). PROJECT.md'ye not eklendi.

## 2026-10-27 — Yuvarlama (K6) ve İşlemler sekmesi (K5)

- **K6 / TD-03:** `roundAmount` (para 2, gram altın 3 hane). `DebtsService.updateDebt` (ödenen/kalan), `addPayment` (yeni kalan), `revertPayment` (SQL `ROUND(..., CASE ...)`). Node testi: `0.3−0.1`, `100.1−0.1`, gram/çeyrek, SQL geri alma.
- **K5 navigasyon:** Gelir ve Gider sekmeleri kaldırıldı; yeni "İşlemler" (`swap-vertical`):
  - `TransactionService.getMonthlyTransactions` (iki tür, kategori join).
  - `features/transactions/components/TransactionForm.tsx`: tam ekran modal; yeni kayıtta Gider/Gelir seçici; düzenlemede tür sabit; giderde vade/hatırlatma; eski iki ekranın kaydet/düzenle mantığı birleşti.
  - `screens/TransactionsScreen.tsx`: MonthSelector, ay TL gelir/gider toplamı, Tümü/Gelir/Gider filtresi, birleşik liste (işaretli ve renkli tutar, borca bağlıysa 🔗), çöp kutusu ile silme, FAB (filtre Gelir ise gelir formu açar).
  - `IncomeScreen.tsx`, `ExpenseScreen.tsx` silindi (`git rm`).
- **Doğrulama:** `tsc` temiz; cihaz: İşlemler listesi (3 kayıt, toplamlar), + ile "Yeni Gider" formu ekran görüntüsüyle doğrulandı; yeni hata yok.

## 2026-10-27 — Dashboard yenileme (kullanıcı isteği)

- **Neden:** Kullanıcı: ana sayfadaki grafik daha kullanışlı ve göze hitap eden olsun; grafik şart değil.
- **Form seçimi (dataviz skill):** 2 değerli bar grafik yerine kahraman sayı (ay neti) + iki stat; kategori dağılımı için sıralı yatay çubuk listesi (tek renk = primary, kategori kimliği ikon rengiyle; metinler metin token'larında). Döviz/altın TL'ye çevrilemediği için ayrı liste.
- **Ne:** `ExpenseService.getMonthlyCategoryBreakdown(year, month, currency)`; `DebtsService.getDebtSummary` artık `gold_type` ile gruplar ve `DebtTotal` döner; tipler `CategoryTotal`, `DebtTotal`; `format.ts` `formatMoney`. `DashboardScreen` baştan yazıldı (BarChart kaldırıldı; borç kutuları Borçlar sekmesine götürür).
- **Doğrulama:** `tsc` temiz; cihaz ekran görüntüsü: net +410 ₺, gelir 1.000, gider 590, %59 çubuğu, Borç Ödemesi %85 / Kira %15, borç kutuları. Yeni hata yok.

## 2026-10-27 — Faz 3 / Adım 4: Listelerde ay seçimi (BUG-10, BUG-19)

- **Ne:** Yeni `components/MonthSelector.tsx`. Dashboard'daki elle yazılmış ay seçici (+ `handlePrevMonth/NextMonth/isNextDisabled` ve stilleri) bununla değiştirildi. Gelir/Gider: "Bu Ayki …" yerine "Gelirler/Giderler" + `MonthSelector`; `listMonth` state'i, `useFocusEffect` bağımlılığı `[listMonth]`.
- **Bulunan hata (BUG-19):** Dashboard `setMonth` ayın 29–31'inde taşıyıp aynı ayda kalıyordu. Bileşen ayın 1'ini kullanır.
- **Doğrulama:** `tsc` temiz; cihazda Dashboard'da Ekim -> Eylül -> Ekim geçişi çalıştı (adb ile). Logcat'teki `handlePrevMonth/MonthSelector doesn't exist` hataları düzenleme ara durumundan; PROJECT.md'ye düzenleme sırası kuralı eklendi.

## 2026-10-27 — FEAT-06 (kısmi): Borç ödemeleri otomatik gelir/gider kaydı

- **Neden:** Kullanıcı isteği: kısmi ödeme veya ödendi işaretleme otomatik gidere (alacakta gelire) işlensin.
- **Ne:**
  - Migration **v3**: `transactions.debt_id` (FK'sız; borç silinse de geçmiş ödemeler kalır) + `cat_debt_collection` "Alacak Tahsilatı" (INCOME, wallet). `DEFAULT_CATEGORIES`'e de eklendi.
  - `DebtsService`: `insertPaymentTransaction` yardımcı; `addPayment` ve `settleDebt` borç güncellemesi + işlem ekleme `withTransactionAsync` içinde; yeni `revertPayment`.
  - Gelir/Gider ekranı: `debt_id`'li kayda dokununca "Otomatik kayıt" bilgisi (düzenleme yok); silme onayı "ödeme geri alınacak" der ve `revertPayment` çağırır.
  - Borçlar ekranı: "Ödendi/Tahsil Et" onayı kalan tutarın gider/gelir olarak kaydedileceğini söyler; kısmi ödeme modalında bilgi satırı.
  - Yedek içe aktarma `debt_id`'yi taşır.
- **Doğrulama:** `tsc` temiz; Node: v3 migration (sütun + kategori), geri alma SQL'i (yeniden açma, toplamla sınırlama). Cihaz: `Database migrated to v3`. Akış kullanıcı testi bekliyor.

## 2026-10-27 — Faz 3 / Adım 3: Borç düzenleme/silme (FEAT-05), tarih temizleme (BUG-18), kategori ızgarası

- **Kategori ızgarası:** kullanıcı bildirdi: 4 yerine 3'lü diziliyor. Sebep `width: '23.5%'` + `gap: 8` ~360dp'de taşıyordu. `%25` hücre + iç padding, kutular küçültüldü. Cihaz ekran görüntüsüyle 4'lü doğrulandı. Commit `e02df27`.
- **DebtsService:** `updateDebt` (ödenen = eski toplam − kalan korunur; yeni toplam ≤ ödenen ise hata; eski bildirim iptal), `deleteDebt` (kalıcı, bildirim iptal).
- **DebtsScreen:** karta dokun -> aynı modal düzenleme modunda ("Borcu/Alacağı Düzenle", "Güncelle", kısmi ödenmişse bilgi notu, altta "Kaydı Sil" + onay). FAB formu sıfırlayıp açar. Süresi geçmiş hatırlatma düzenlemede boş gelir.
- **BUG-18:** Gider ve Borç formlarında dolu vade/hatırlatma alanında ✕ ikonu (hitSlop 10).
- **Doğrulama:** `tsc` temiz; cihazda hata ekranı yok (logcat'teki iki TransformError düzenleme ara durumlarından). Akış kullanıcı testi bekliyor.

## 2026-10-27 — Faz 3 / Adım 2: Gelir/gider düzenleme (FEAT-05 kısmi)

- **Ne:**
  - `IncomeService.updateIncome`, `ExpenseService.updateExpense` (eski hatırlatmayı iptal eder; ekran yenisini planlar).
  - `format.ts`: `parseLocalDate` (YYYY-MM-DD -> yerel Date), `amountToInput` (1250.5 -> "1250,5").
  - Gelir/Gider ekranı: kayıt kartına dokun -> form dolar, sayfa başa kayar, "Kaydı düzenliyorsunuz · Vazgeç" bandı, buton "Güncelle", düzenlenen kart primary kenarlıklı. Düzenlenen kayıt silinirse form sıfırlanır. Süresi geçmiş hatırlatma düzenlemede boş gelir (aksi halde kayıt engellenirdi).
- **Doğrulama:** `tsc` temiz; Node: tarih ve tutar gidiş-dönüş testleri geçti. Cihaz: hata logu yok, `Database migrated to v2` görüldü. Düzenleme akışı kullanıcı testi bekliyor.
- **Yeni bulgu:** BUG-18 (vade/hatırlatma temizlenemiyor).

## 2026-10-27 — Rebuild sonrası: linear-gradient geri yüklendi

- Rebuild sonrası `USE_EXACT_ALARM: granted=true` (dumpsys package). Ancak uygulama açılışta çöktü: `Gradient package was not found`. Sebep: TD-05'te `react-native-linear-gradient` "kullanılmıyor" diye kaldırılmıştı; gifted-charts'ın peer dependency'si. `npm install react-native-linear-gradient@^2.8.3` ile geri yüklendi. Tekrar native rebuild gerekiyor.
- Ders: paket kaldırmadan önce peer dependency kontrolü (PROJECT.md'ye kural eklendi).

## 2026-10-27 — Faz 3 / Adım 1: Kategori seçimi (BUG-08)

- **Ne:**
  - Migration **v2**: geçersiz Ionicons adları düzeltildi (`file` -> `document-text`, `credit-card` -> `card`).
  - `db.ts` `DEFAULT_CATEGORIES` (14 adet: 4 gelir, 10 gider; yeni: Ek Gelir, Gelir/Diğer, Yeme-İçme, Sağlık, Giyim, Eğlence, Gider/Diğer). `seedCategories` her açılışta `INSERT OR IGNORE` -> kategoriler silinmez, arşivlenir.
  - Yeni `CategoryService.getCategories(type)`, `Category` tipi, `components/CategoryPicker.tsx` (4'lü ikon ızgarası).
  - Gelir/Gider: kategori seçimi zorunlu, sabit `cat_salary`/`cat_market` kaldırıldı; liste sorguları `LEFT JOIN categories`, kayıtlarda kategori ikonu + adı.
- **Doğrulama:** `tsc` temiz; Node testi: v1 -> v2 ikonlar düzeldi, diğerleri dokunulmadı, `INSERT OR IGNORE` mevcut kaydı ezmiyor. Rebuild sonrası kullanıcı: kategori seçimi, bildirim zamanlaması ve bildirimden Borçlar'a yönlendirme çalışıyor.

## 2026-10-27 — Faz 1 / Adım 3: Bildirim düzeltmeleri (BUG-05, 06, 07) + TD-06

- **BUG-05:** `App.tsx` bildirime dokunulunca `navigate('Root', { screen })` (RN Navigation 7 iç içe ekrana çıplak adla gitmez; `@react-navigation/core` 7.14.0'da `navigationInChildEnabled = false` doğrulandı). Uygulama kapalıyken dokunma: `Notifications.getLastNotificationResponse()`; navigasyon hazır değilse ekran `pendingScreen`'de bekler, `NavigationContainer.onReady`'de açılır; yanıt `clearLastNotificationResponse()` ile temizlenir.
- **BUG-06:** `NotificationService.scheduleNotification` geçmiş tarihte hata fırlatır (eski: 5 sn sonra tetikle). Gider ve Borç formları kaydetmeden önce "Geçersiz hatırlatma" uyarısı verir.
- **BUG-07:** `NotificationService.cancelAll()`. `clearAllData` önce tüm bildirimleri iptal eder. `importData` commit'ten sonra iptal eder ve gelecek tarihli gider/borç hatırlatmalarını yeniden kurup yeni `notification_id`'leri yazar.
- **TD-06:** `.gitignore` += `.gradle/`, `.idea/`.
- **Doğrulama:** `tsc` temiz; cihazda uygulama yeniden yüklendi, DB init başarılı. Bildirim yönlendirmesi kullanıcı testi bekliyor.
- **Test sırasında bulunan iki hata (aynı adımda düzeltildi):**
  - BUG-15: Hatırlatma seçiminde çökme (`mode="datetime"` Android'de yok). Yeni `src/core/utils/pickDateTime.ts` -> `pickDateTimeAndroid` (tarih + saat diyaloğu, `minimumDate` şimdi). Gider ve Borç ekranları Android'de bunu, iOS'ta inline picker'ı kullanır.
  - BUG-16: Yedek dışa aktarma bozuktu. `BackupService` artık `expo-file-system/legacy` kullanıyor; `as any` kaldırıldı, `tsc` gerçek tiplerle temiz.
  - Uygulama `adb am force-stop` + `monkey` ile yeniden başlatıldı; DB init başarılı.
  - Kullanıcı testi: dışa aktarma çalışıyor (BUG-16 doğrulandı). Hatırlatma bildirimi geç geldi (uygulama açılınca) -> BUG-17.
  - BUG-17: `app.json` `android.permissions: ["android.permission.USE_EXACT_ALARM"]`; `npm uninstall @react-native-picker/picker react-native-linear-gradient` (TD-05); `npx expo prebuild -p android --no-install` ile manifest güncellendi. Native rebuild (`npx expo run:android`) kullanıcıda.

## 2026-10-27 — Faz 1 / Adım 2: Sürümlü migration altyapısı (TD-02)

- **Ne:** Yeni `src/core/database/migrations.ts` (`runMigrations`, `LATEST_SCHEMA_VERSION`). v1 = mevcut taban şema + eski try/catch `ALTER` sütunları (`PRAGMA table_info` kontrolüyle). `db.ts`'teki şema SQL'i ve try/catch blokları kaldırıldı.
- **Neden:** Faz 4–6'daki yeni tablolar (hesaplar, yatırımlar, taksitler) için sıralı, geri alınabilir şema değişikliği gerekiyordu.
- **Doğrulama:** Node + `node:sqlite` shim ile: v0 (eski sütunsuz) DB -> v1, veri korundu, ikinci çalıştırma no-op, boş DB -> v1, ileri sürüm reddedildi. Cihaz: logcat `Database migrated to v1`; çekilen kopyada `user_version=1`, tüm sütunlar var, 2 işlem + 7 kategori korunmuş (kopya silindi). `tsc` temiz.
- **Not:** Düzenleme sırasında Fast Refresh ara durumda bir kez `runMigrations doesn't exist` logladı (import henüz eklenmemişti); sonraki yeniden yükleme başarılı.

## 2026-10-27 — Faz 2 / Adım 3: Ayarlar, Genel Bakış ve uygulama kabuğu teması

- **Ne:**
  - `SettingsScreen` temalı yeniden yazıldı: emoji tema butonları -> `SegmentedControl`; içe aktar butonu ikincil stil; dışa/içe aktarma handler'ları ayrı fonksiyon.
  - `BackupService.importData` -> `Promise<boolean>`; iptalde "Başarılı" çıkmıyor (BUG-14).
  - `DashboardScreen`: tekrar başlık ve `paddingTop: 60` kaldırıldı, `<` `>` yerine Ionicons chevron (44dp), grafik eksen yazıları temalı, `colors: any` -> `ThemeColors`.
  - Gelir/Gider ekranlarından "Gelir Ekle"/"Gider Ekle" başlıkları kaldırıldı (BUG-03).
  - `App.tsx`: `ThemeProvider` artık yükleme/hata ekranlarını da sarıyor; StatusBar ikon rengi temaya göre; NavigationContainer'a tema verildi (ekran geçişlerinde beyaz flaş yok).
- **Doğrulama:** `tsc --noEmit` temiz; ekranlarda ham hex yok. Cihaz ekran görüntüsü: Genel Bakış tek başlıklı, chevron'lar doğru. Kullanıcı: Sistem modu cihazın koyu modunu doğru izliyor.
- **Düzeltme notu:** "Sistem modu rebuild ister" tahmini yanlıştı. Native tema DayNight; `app.json` `userInterfaceStyle` Android'de `expo-system-ui` olmadan yok sayılır. Ayar yine de `"automatic"` yapıldı (tutarlılık, iOS).

## 2026-10-27 — Faz 2 (öne çekildi) / Adım 2: Seçim çipleri, temalı diyaloglar

- **Neden:** Kullanıcı bildirdi: seçilen para birimi görünmüyor (BUG-13); pop-up'lar daha güzel olsun. `adb` ekran görüntüsüyle doğrulandı: telefon koyu modda (`ui_night_mode=2`), Picker metni beyaz-üstüne-beyaz.
- **Ne:**
  - `colors.ts` DESIGN_SYSTEM paletine geçti (+ `surfaceMuted`, `onPrimary`, `owe`, `gold`, `overlay`).
  - Yeni `components/SegmentedControl.tsx`, `components/AppDialog.tsx`, `features/transactions/options.ts`.
  - Income, Expense, Debts: Picker -> SegmentedControl, tüm renkler token, TextInput yazı/placeholder rengi. Altın türü varsayılanı `gram` (artık "seçmediniz" hatası yok).
  - Tüm `Alert.alert` -> `AppAlert.alert` (Income, Expense, Debts, Settings); emoji başlıklar kaldırıldı.
  - TabNavigator: header ve tab bar temalı.
- **Doğrulama:** `tsc --noEmit` temiz; kodda native `Alert`/`Picker` kalmadı. Cihazda görsel kontrol kullanıcıda.
- **Kalan:** Settings ekranı renkleri, Dashboard çift başlık, `app.json` automatic (rebuild), Picker paketinin kaldırılması (rebuild).

## 2026-10-27 — Faz 1 / Adım 1: Tarih ve tutar doğruluğu (BUG-01, BUG-02)

- **Ne:** Yeni `src/core/utils/format.ts`: `toLocalDateString(date)` (yerel YYYY-MM-DD), `parseAmount(str)` (TR "1.250,50" ve "1250.50" kabul, ≤0/geçersizse `null`).
- **Nerede:** `IncomeScreen`, `ExpenseScreen` (kayıt tarihi + tutar), `DebtsScreen` (borç tutarı + kısmi ödeme), `BackupService` (yedek dosya adı tarihi).
- **Doğrulama:** Node ile 15 `parseAmount` vakası geçti; 1 Ekim 01:30 için eski kod `2026-09-30`, yeni kod `2026-10-01` üretti. `tsc --noEmit` temiz. Cihaz testi kullanıcıda.
- **Not:** Bu düzeltmeden önce gece 00:00–02:59 arası girilmiş eski kayıtlar DB'de bir gün geride kalmış olabilir; otomatik düzeltilmedi.

## 2026-10-27 — Kararlar ve commit'ler

- **Git:** `dev` dalı açıldı. Bekleyen kod değişiklikleri `6f406fc`'de, hafıza dokümanları ayrı commit'te.
- **Kararlar (ROADMAP K1–K4):** kurlar ücretsiz API ile otomatik; yatırım = altın, gümüş, döviz; taksit = yalnızca kredi kartı. Faz 5 ve 6 kapsamı buna göre daraltıldı.
- **Cihaz:** Galaxy S23 USB ile bağlı ve yetkili (`adb devices` -> `device`).

## 2026-10-27 — Faz 0: Proje denetimi ve hafıza kurulumu

- **Ne:** Tüm kaynak kod (≈3300 satır, 18 dosya) okundu. `CLAUDE.md` ve `docs/` altında PROJECT, ROADMAP, ISSUES, DESIGN_SYSTEM, CHANGELOG oluşturuldu.
- **Bulgular:** 12 hata (BUG-01..12), 6 eksik özellik (FEAT-01..06), 9 teknik borç (TD-01..09). En kritik: tarih saat dilimi kayması (BUG-01), virgüllü tutar `NaN` (BUG-02).
- **Tasarım:** `ui-ux-pro-max` ile tasarım sistemi araştırıldı; palet alındı, glassmorphism ve el yazısı fontlar finans uygulamasına uymadığı için reddedildi.
- **Başlangıç durumu:** Son commit `b41c35b`. Commit edilmemiş değişiklikler mevcut (kısmi ödeme, kayıt silme, aylık listeler, gider bildirim iptali, yedekte yeni alanlar, EAS ayarları, `expo run:android` script'leri).
- **Doğrulama:** `npx tsc --noEmit` hatasız. Kod değişikliği yapılmadı.
