# Mizan Tasarım Sistemi

> Kaynak: `ui-ux-pro-max` skill'i (design-system + typography + react-native stack aramaları, 2026-10-27), finans uygulamasına göre süzüldü.
> Durum: **uygulanıyor**. Token'lar `src/core/theme/colors.ts`'te (kaynak orası). Hazır bileşenler: `SegmentedControl`, `AppDialog`/`AppAlert`, `CategoryPicker`, `AccountPicker`, `MonthSelector`.
> **2026-10-28: Zümrüt tema** (kullanıcı isteği: Kuveyt Türk'ü andıran, teşvik edici yeşil; banka rengi birebir kopyalanmadı). Skill renk araması yeşil-primary finans paleti döndürmedi; temel: skill'in "kâr yeşili" `#059669` + 4.5:1 kuralı. Kontrastlar script ile ölçüldü (tüm metin token'ları background/surface/surfaceMuted üzerinde ≥4.5).

## Yön

- **Stil:** sade "fintech minimal": düz yüzeyler, yumuşak kartlar, net hiyerarşi, büyük ve okunaklı rakamlar.
- Skill'in önerdiği glassmorphism **alınmadı**: Android'de blur pahalı ve kontrast riski yüksek. Yalnızca modal arka planında hafif karartma kullanılır.
- Skill'in önerdiği "Caveat + Quicksand" fontu ve "landing page" deseni **alınmadı**: finans verisine uymuyor.
- Koyu tema birinci sınıf: her ekran her iki temada da test edilir.

## Renk token'ları

Zümrüt tema (2026-10-28). Açık: derin zümrüt + hafif yeşil tonlu zemin (kullanıcı onayladı). Koyu (2026-10-29 rev.): ilk sürüm (yeşil-siyah zemin `#06120D`, kart `#0E1D16`) "boğuk" bulundu; katmanlar ayrışmıyordu. Yeni koyu: hafif yeşil tonlu nötr antrasit, belirgin katman basamakları, nane tonlu beyaz yazı; renk vurgusu zümrüt aksanlar ve **gradyanlı hero kartlardan** gelir.

| Token | Açık | Koyu | Kullanım |
|---|---|---|---|
| `background` | `#F3F7F5` | `#0C1210` | Ekran zemini |
| `surface` / `card` | `#FFFFFF` | `#151C19` | Kart, sheet, tab bar |
| `surfaceMuted` | `#EEF5F1` | `#1E2723` | Input zemini, seçilmemiş çip, ikincil buton |
| `border` | `#D5E3DB` | `#2B3631` | Ayırıcı, input kenarı |
| `text` | `#0A1F16` | `#F1F7F4` | Ana metin |
| `textSecondary` | `#3D584B` | `#A3B5AD` | Etiket, meta |
| `textTertiary` | `#526B60` | `#879A92` | İpucu, tarih |
| `primary` | `#047857` | `#34D399` | Ana eylem, aktif sekme, ilerleme |
| `onPrimary` | `#FFFFFF` | `#052E1F` | primary zemin üstü metin |
| `income` | `#157036` | `#4ADE80` | Gelir, pozitif |
| `expense` | `#B91C1C` | `#F87171` | Gider, negatif |
| `owe` | `#B93D0B` | `#FB923C` | Borçlarım, satış |
| `receivable` | `#1D4ED8` | `#60A5FA` | Alacaklarım |
| `gold` | `#8F5806` | `#FBBF24` | Altın |
| `error` | `#C81E1E` | `#F87171` | Yıkıcı eylem, gider kaydet butonu |
| `info` | `#0E7490` | `#22D3EE` | Bilgi diyaloğu |

**Hero kartlar (`components/HeroCard.tsx`):** Ekranın üstündeki özet kartı (Genel Bakış "Bu ayın neti", Varlıklar "Hesaplardaki net", Taksitler "Bu ayın taksitleri"). Koyu temada `heroGradient` `#033B2E → #05513D → #066A4D` (sol üst -> sağ alt), açık temada tek renk beyaz (= eski kart). İçerik yalnız `heroText` (beyaz/koyu), `heroTextSecondary` (koyuda %90 nane beyazı), `heroMuted` (iç kutular, koyuda %8 beyaz), `heroTrack`/`heroFill` (ilerleme), `heroBorder` kullanır. Gradyanın her noktasında metin ≥4.5:1 (script ile). Ekran başına en fazla bir hero kart.

**Renkli zemin üstü yazı:** `readableTextOn(bg)` (`colors.ts`) beyaz ile `#06120D` arasından kontrastı yüksek olanı seçer. Açık temada koyu tonlar -> beyaz, koyu temada parlak tonlar -> koyu yazı. Renkli zeminli her buton/çip bunu kullanır (`SegmentedControl`, `AppDialog`, form kaydet butonları, Al/Sat, Tüm Verileri Sil). `onPrimary` yalnız `primary` zemin için.

Kural: bileşenlerde ham hex yok; her renk `useTheme().colors` üzerinden. İstisna: kategori renkleri kullanıcı verisidir (`options.CATEGORY_COLORS`, DB'de saklanır), yalnız ikonla birlikte ton olarak kullanılır. Renk tek başına anlam taşımaz: gelir/gider ayrımı ayrıca işaret (+/−) veya ikonla gösterilir.

## Tipografi

- Font: sistem fontu (Roboto / SF). IBM Plex Sans önerisi kullanıcı kararıyla alınmadı (K9).
- Tüm tutarlarda `fontVariant: ['tabular-nums']` (rakamlar hizalı).
- Ölçek: `display 32/700` (toplam bakiye) · `title 20/700` · `heading 17/600` · `body 15/400` · `label 13/500` · `caption 12/400`. Gövde metni 12'nin altına inmez.

## Boşluk, şekil, dokunma

- Boşluk ölçeği: 4 · 8 · 12 · 16 · 24 · 32. Ekran yatay kenar boşluğu 16.
- Köşe: input/buton 10, kart 16, bottom sheet üstü 24.
- Dokunma hedefi en az 44×44 dp; küçük ikonlarda `hitSlop`.
- Gölge yerine ince kenar + zemin farkı tercih edilir (koyu temada gölge görünmez).

## Etkileşim

- `Pressable` kullan, `TouchableOpacity` değil. Android'de `android_ripple`, iOS'ta basılıyken opaklık 0.7. Basit butonlar için `components/Touchable` (Pressable + opaklık 0.7); ripple istenen satır/kartlarda `Pressable` + `android_ripple` + `overflow: 'hidden'`.
- Her async eylemde yükleme durumu; buton yükleme sırasında devre dışı.
- Yıkıcı eylemler onay ister; başarılı ekleme için `Alert` yerine sessiz geri bildirim (liste güncellenir, form temizlenir).
- Animasyon 150–250 ms; çıkış girişten kısa.
- Güvenli alan: başlıklar `useSafeAreaInsets` ile, sabit `paddingTop: 60` yok.

## İkonlar

- Yalnızca Ionicons (`@expo/vector-icons`). Emoji ikon olarak kullanılmaz (Alert başlıkları dahil).
- Kategori ikonları `categories.icon` alanındaki Ionicons adlarıyla eşleşir.

## Diyaloglar

`Alert.alert` kullanılmaz. Yerine `AppAlert.alert(title, message?, buttons?, variant?)`. İmza Alert ile aynı, ek olarak `variant`: `info` | `success` | `error` | `warning`; ikon ve renk buradan gelir. Buton `style`: `cancel` gri, `destructive` kırmızı, varsayılan primary. `AppDialogHost` `App.tsx`'te `ThemeProvider` içinde bir kez bağlı.

Başlık kısa ve somut ("Geçersiz tutar"); "Hata" yalnızca beklenmeyen hatalarda. Emoji yok.

## Seçim

Kısa seçenek listeleri (≤ 4–5) için native `Picker` değil `SegmentedControl`. Seçenekler `src/features/transactions/options.ts`'te. Altın türü seçiminde `activeColor={colors.gold}`.

## Ortak bileşenler (Faz 2'de oluşturulacak)

`src/components/` altında: `Screen` (safe area + zemin), `Card`, `AmountText` (para formatı + renk + tabular), `Button` (primary/secondary/danger, yükleme), `SegmentedControl` (para birimi, borç/alacak, tema), `FormField` (görünür etiket + hata metni), `ListRow`, `EmptyState`, `Sheet` (form modalı).

Para/tarih formatlama tek yerde: `src/core/utils/format.ts` (TD-01, BUG-01, BUG-12 ile birlikte).

## Teslim öncesi kontrol listesi

- [ ] Açık ve koyu temada kontrast 4.5:1
- [ ] Ham hex yok, emoji ikon yok
- [ ] Tüm dokunma hedefleri ≥ 44 dp, basma geri bildirimi var
- [ ] Güvenli alan üst/alt doğru, çift başlık yok
- [ ] Boş, yükleme ve hata durumları tasarlanmış
- [ ] Tutarlar tabular, `tr-TR` formatlı
