# Mizan — Claude Çalışma Kılavuzu

Kişisel muhasebe / bütçe uygulaması (React Native + Expo, tamamen offline, SQLite). Tek kullanıcı: proje sahibi.

## Oturum başı protokolü (ZORUNLU)

Projeyi anlamak için kaynak dosyaları baştan taramak yerine önce bu hafıza dosyalarını oku:

1. [docs/PROJECT.md](docs/PROJECT.md) — vizyon, stack, mimari, veri modeli, dosya haritası
2. [docs/ROADMAP.md](docs/ROADMAP.md) — fazlar, sıradaki iş, açık kararlar
3. [docs/ISSUES.md](docs/ISSUES.md) — bilinen hatalar ve teknik borç (ID'li)
4. [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — UI kuralları, renk/tipografi token'ları
5. [docs/CHANGELOG.md](docs/CHANGELOG.md) — oturum oturum ne yapıldı

Kaynak dosyayı yalnızca üzerinde değişiklik yapılacaksa veya doküman yetersiz/şüpheliyse oku.

## Oturum sonu protokolü (ZORUNLU)

Her anlamlı değişiklikten sonra:
- `CHANGELOG.md`'ye tarihli kayıt ekle (ne, neden, hangi dosyalar, nasıl doğrulandı).
- Kapanan sorunları `ISSUES.md`'de `[x]` yap; yeni bulunanları ID ile ekle.
- `ROADMAP.md` checkbox'larını güncelle.
- Şema/mimari/dosya yapısı değiştiyse `PROJECT.md`'yi güncelle.
- Doküman ile kod çelişirse kod doğrudur; dokümanı düzelt.

## Çalışma ilkeleri

- Karpathy ilkeleri: varsayımı açıkça söyle, belirsizse sor; en az kodla çöz; yalnızca istenen yere dokun; her işi doğrulanabilir hedefe bağla.
- UI işlerinde `DESIGN_SYSTEM.md` kuralları geçerli (ui-ux-pro-max skill'inden türetildi).
- Kullanıcı ile Türkçe konuş. Kod tanımlayıcıları İngilizce, kullanıcıya görünen metinler Türkçe.
- Doğrulama: `npx tsc --noEmit` her değişiklikten sonra temiz olmalı. Test altyapısı yok (bkz. ISSUES).
- Kullanıcı uygulamayı Expo Go ile değil, Android Studio üzerinden fiziksel telefonda native build ile çalıştırır (`npx expo run:android`). Native modül eklemek mümkün ama rebuild gerektirir.
- Commit yalnızca kullanıcı isterse.
