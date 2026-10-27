# Bilinen Sorunlar ve Teknik Borç

> İlk denetim: 2026-10-27. ID'ler kalıcıdır; kapanınca silme, `[x]` yap ve CHANGELOG'a referans ver.
> Önem: **K** kritik (veri yanlışlığı/kayıp), **Y** yüksek, **O** orta, **D** düşük.

## Hatalar

- [x] **BUG-01 (K) Tarih saat dilimi kayması.** _Düzeltildi 2026-10-27: `toLocalDateString` (core/utils/format.ts)._ Gelir/gider kaydında `txDate.toISOString().split('T')[0]` UTC'ye çevirir. Türkiye UTC+3: gece 00:00–02:59 arası girilen kayıt bir önceki güne (ay başında önceki aya) yazılır. Dosyalar: `IncomeScreen.tsx`, `ExpenseScreen.tsx`. Çözüm: yerel tarihten `YYYY-MM-DD` üreten tek yardımcı.
- [x] **BUG-02 (K) Tutar ayrıştırma / doğrulama yok.** _Düzeltildi 2026-10-27: `parseAmount` 4 formda (gelir, gider, borç, kısmi ödeme)._ `Number(amount)`: Türkçe klavyeden gelen `12,50` -> `NaN`; negatif ve sıfır kabul ediliyor. Gelir, gider, borç formları. Kısmi ödeme formu da virgülü kabul etmiyor.
- [x] **BUG-03 (Y) Çift başlık.** _Düzeltildi 2026-10-27: Dashboard'daki tekrar başlık + `paddingTop: 60` kaldırıldı; Gelir/Gider'deki "… Ekle" başlıkları kaldırıldı (nav header yeterli)._ Bottom tab varsayılan header'ı açık; Dashboard ayrıca `paddingTop: 60` ile kendi başlığını çiziyor. Gelir/Gider ekranlarında da header + "Gelir Ekle" başlığı tekrar ediyor.
- [x] **BUG-04 (Y) Koyu tema yarım.** _Kapandı 2026-10-27. Düzeltme: Sistem modu zaten çalışıyordu (kullanıcı doğruladı): native tema `Theme.AppCompat.DayNight`, `app.json` `userInterfaceStyle` Android'de yalnızca `expo-system-ui` kuruluysa uygulanır (kurulu değil). Tutarlılık için `"automatic"` yapıldı. Aşağıdaki ilk tespit kısmen yanlıştı._ _Kısmen 2026-10-27: tüm ekranlar, header, tab bar, App yükleme/hata ekranı, StatusBar ve NavigationContainer teması temalı. Kalan yalnızca `app.json` `"automatic"` (native rebuild gerekir; "Sistem" modu bu olmadan cihaz temasını görmeyebilir)._ Yalnızca Dashboard `useTheme` kullanıyor; diğer 4 ekran, tab bar, App yükleme/hata ekranları sabit açık renk. Ayrıca `app.json` -> `userInterfaceStyle: "light"` olduğu için "Sistem" modu cihaz koyu olsa bile hep açık döner (`"automatic"` olmalı).
- [x] **BUG-05 (Y) Bildirime tıklama yönlendirmesi çalışmıyor.** _Düzeltildi 2026-10-27 (`navigate('Root', { screen })` + soğuk başlatma için `getLastNotificationResponse` + hazır olmayan navigasyon için bekleyen ekran). Kullanıcı cihazda doğruladı._ React Navigation 7'de `navigate('Debts')` iç içe navigator'daki ekrana kendiliğinden gitmez; kök stack'te yalnızca `Root` var. Doğru çağrı: `navigate('Root', { screen: 'Debts' })`.
- [x] **BUG-06 (O) Geçmiş tarihli hatırlatma 5 sn sonra tetikleniyor.** _Düzeltildi 2026-10-27: formlar kaydetmeden uyarıyor; servis geçmiş tarihte hata fırlatıyor._ `NotificationService.scheduleNotification` geçmiş tarihi sessizce "şimdi+5sn"ye çeviriyor. Kullanıcı uyarılmalı ya da planlanmamalı.
- [x] **BUG-07 (O) Veri silme / içe aktarma bildirimleri temizlemiyor.** _Düzeltildi 2026-10-27: `NotificationService.cancelAll`; `clearAllData` iptal ediyor; içe aktarma commit sonrası iptal + gelecek tarihli hatırlatmaları yeniden kuruyor (`rescheduleReminders`)._ `clearAllData` ve `importData` planlı bildirimleri iptal etmiyor; içe aktarılan `notification_id`'ler bu cihazda geçersiz, hatırlatmalar yeniden planlanmıyor.
- [x] **BUG-08 (O) Kategori seçimi yok.** _Düzeltildi 2026-10-27: `CategoryPicker`, zorunlu seçim, listelerde kategori. Eski kayıtlar kendi kategorilerinde (Maaş/Market) kalır._ Tüm gelirler "Maaş", tüm giderler "Market" kategorisine yazılıyor (`category_id` sabit).
- [ ] **BUG-09 (O) "Net Varlık" yanıltıcı.** Dashboard'daki değer yalnızca seçili ayın gelir − gideri; gerçek varlık (hesap bakiyesi, yatırım, borç) değil.
- [x] **BUG-10 (D) Gelir/Gider listeleri yalnızca içinde bulunulan ayı gösteriyor.** _Düzeltildi 2026-10-27: ortak `MonthSelector` listelerin üstünde._
- [x] **BUG-19 (O) Ayın 29–31'inde önceki aya geçilemiyor.** Dashboard `setMonth(getMonth() - 1)` taşıyordu (31 Ekim -> "31 Eylül" -> 1 Ekim). _Düzeltildi 2026-10-27: `MonthSelector` her zaman ayın 1'ini üretir._
- [ ] **BUG-11 (D) İçe aktarma transaction'ı.** `BEGIN/COMMIT` `execAsync` ile elle yönetiliyor; expo-sqlite'ın `withExclusiveTransactionAsync`'i daha güvenli. Ayrıca yedek dosyasındaki alanlar tip/şema kontrolünden geçmiyor.
- [x] **BUG-13 (Y) Para birimi seçimi görünmüyor.** Telefon koyu moddayken native `Picker`'ın seçili değeri beyaz zemine beyaz yazıyla çiziliyordu (kullanıcı bildirdi, ekran görüntüsüyle doğrulandı). _Düzeltildi 2026-10-27: `Picker` kaldırıldı, yerine `SegmentedControl`._
- [x] **BUG-14 (D) İçe aktarmada dosya seçimi iptal edilince yine "Başarılı" çıkıyor.** _Düzeltildi 2026-10-27: `importData` artık `boolean` döner (iptal = `false`)._
- [x] **BUG-15 (Y) Hatırlatma tarihi seçilince uygulama çöküyor.** `mode="datetime"` Android'de yok (datetimepicker 8.4.4: Android modları yalnızca `date`/`time`); kapanırken `pickers['datetime'].dismiss()` -> `Cannot read property 'dismiss' of undefined`. Kullanıcı bildirdi, logcat ile doğrulandı. _Düzeltildi 2026-10-27: Android'de `pickDateTimeAndroid` (tarih, sonra saat diyaloğu, `DateTimePickerAndroid.open`); inline picker yalnızca iOS._
- [x] **BUG-16 (K) Yedek dışa aktarma çalışmıyor.** SDK 54'te `expo-file-system` kök modülünde `EncodingType`/`documentDirectory` yok -> `Cannot read property 'UTF8' of undefined` (logcat 16:50). `FileSystem as any` hatayı tip kontrolünden gizliyordu. _Düzeltildi 2026-10-27: `expo-file-system/legacy` import, `as any` kaldırıldı._
- [x] **BUG-17 (Y) Hatırlatma bildirimi zamanında gelmiyor** _(rebuild sonrası `USE_EXACT_ALARM: granted=true`, kullanıcı doğruladı)_, uygulama açılınca geliyor (kullanıcı bildirdi). Sebep: manifest'te exact alarm izni yok -> `ExpoSchedulingDelegate.kt:106` `setAndAllowWhileIdle` (inexact) kullanıyor, Samsung Doze erteliyor. _Düzeltme 2026-10-27: `app.json` `android.permissions: [USE_EXACT_ALARM]` (Android 13+ otomatik verilir; kişisel kurulum olduğu için Play politikası sorun değil), prebuild ile manifest'e işlendi. Native rebuild + cihaz testi bekliyor._ Not: Android 12 (SDK 31–32) cihazlar için `SCHEDULE_EXACT_ALARM` gerekirdi; hedef cihaz Android 16, eklenmedi.
- [ ] **BUG-12 (D) Altın adet gösterimi formatsız** (`${value} Adet`), gram `toFixed(2)` ile; yerel ayar formatı yok.

## Eksik özellikler (vizyona göre)

- [ ] **FEAT-01 Hesaplar**: banka/nakit/kart hesapları ve bakiyeleri; işlemlerin hesaba bağlanması.
- [ ] **FEAT-02 Yatırımlar**: portföy (altın, döviz, ...), maliyet ve güncel değer.
- [ ] **FEAT-03 Taksitler**: taksit planı, kalan taksit, aylık yük, hatırlatma.
- [ ] **FEAT-04 Net varlık özeti**: hesaplar + yatırımlar + alacak − borç, tek para biriminde.
- [x] **FEAT-05 Kayıt düzenleme**: _Gelir/gider (2026-10-27): listede karta dokun -> form dolar -> "Güncelle". Borç (2026-10-27): karta dokun -> düzenleme modalı; ödenen kısım korunur (kalan = yeni toplam − ödenen); modalda "Kaydı Sil" (kalıcı silme)._
- [x] **BUG-18 (D) Seçilmiş vade/hatırlatma temizlenemiyor**: _Düzeltildi 2026-10-27: Gider ve Borç formlarında dolu tarih alanında ✕ (close-circle) ikonu._
- [ ] **FEAT-06 Borç ödeme geçmişi**: _Kısmen 2026-10-27 (kullanıcı isteği): kısmi ödeme ve "Ödendi/Tahsil Et" artık otomatik gider (OWE, `cat_debt`) / gelir (RECEIVABLE, `cat_debt_collection`) kaydı oluşturuyor, `transactions.debt_id` ile bağlı, borç güncellemesiyle aynı transaction'da. Bu kayıtlar Gelir/Gider ekranında düzenlenemez; silinirse ödeme geri alınır (`revertPayment`). Kalan: borç kartında ödeme geçmişi listesi (debt_id ile sorgulanabilir)._ Not: bu özellikten önceki ödemelerin işlem kaydı yok.

## Teknik borç

- [ ] **TD-01 Kopyalanmış sabitler/formatlayıcılar**: `CURRENCY_SYMBOLS`, `GOLD_LABELS`, `formatTransactionAmount` 4 dosyada (etiketler farklı: "Gram Altın" vs "Gram").
- [x] **TD-02 Migration sürümlemesi yok.** _Düzeltildi 2026-10-27: `src/core/database/migrations.ts`, `PRAGMA user_version` tabanlı; v1 = taban şema. Cihaz DB'si v1'e geçti, veri korundu._
- [ ] **TD-03 Para `REAL`**: kayan nokta yuvarlama hatası riski (ör. kısmi ödemelerde `remaining_amount` 0.0000001 kalabilir). Seçenek: kuruş cinsinden INTEGER ya da her işlemde 2 haneye yuvarlama.
- [ ] **TD-04 UI tutarsızlığı** _(kısmen: tüm `Alert.alert` -> `AppAlert`, tüm emojiler kaldırıldı, ekranlarda ham hex yok; kalan: `TouchableOpacity` -> `Pressable` ve Borçlar kart butonlarının ~36dp dokunma hedefi)_: sabit hex renkler, `TouchableOpacity` (Pressable + ripple önerilir), emoji ikonlar (☀️🌙📱✅❌), dokunma hedefleri < 44dp (kart içi butonlar ~28dp).
- [x] **TD-05 Kullanılmayan bağımlılık**: `@react-native-picker/picker` kaldırıldı (2026-10-27). **Düzeltme:** `react-native-linear-gradient` kullanılmıyor değil: `react-native-gifted-charts`'ın peer dependency'si (`dist/Components/common/LinearGradient.js`). Kaldırılınca uygulama açılışta "Gradient package was not found" ile çöktü; geri yüklendi.
- [x] **TD-06 `.gradle/` ve `.idea/`** `.gitignore`'a eklendi (2026-10-27).
- [ ] **TD-10 Bildirim metinleri kopyalı**: "Ödeme Hatırlatması" başlık/gövde şablonları `ExpenseScreen`, `DebtsScreen` ve `BackupService.rescheduleReminders`'ta tekrar ediyor. Faz 6'da (taksit hatırlatmaları) tek yere toplanmalı.
- [ ] **TD-07 Test yok**: servis katmanı (özellikle tarih/tutar yardımcıları) için birim test altyapısı yok.
- [ ] **TD-08 `DebtsService.getDebtSummary` kullanılmıyor**; Dashboard borçları hiç göstermiyor.
- [x] **TD-09 Commit edilmemiş iş**: 12 dosyadaki bekleyen değişiklik `dev` dalında `6f406fc` ile commit'lendi (2026-10-27).
