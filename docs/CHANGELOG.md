# Geliştirme Günlüğü

En yeni kayıt en üstte. Her kayıt: ne yapıldı, neden, dosyalar, doğrulama.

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
