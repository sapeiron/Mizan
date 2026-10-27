# Mizan Tasarım Sistemi

> Kaynak: `ui-ux-pro-max` skill'i (design-system + typography + react-native stack aramaları, 2026-10-27), finans uygulamasına göre süzüldü.
> Durum: **uygulanıyor**. Token'lar `src/core/theme/colors.ts`'te (kaynak orası). Hazır bileşenler: `SegmentedControl`, `AppDialog`/`AppAlert`.
> Tablodan sapmalar (2026-10-27): koyu `surfaceMuted` `#1E293B` (önerilen `#101A34` zeminden ayırt edilemiyordu), koyu `border` `#334155`, koyu `primary` `#2563EB` ve koyu `error` `#DC2626` (beyaz yazılı butonda 4.5:1 için). Ek token'lar: `overlay`, `textTertiary`, `card`, `divider`, `chart*`.

## Yön

- **Stil:** sade "fintech minimal": düz yüzeyler, yumuşak kartlar, net hiyerarşi, büyük ve okunaklı rakamlar.
- Skill'in önerdiği glassmorphism **alınmadı**: Android'de blur pahalı ve kontrast riski yüksek. Yalnızca modal arka planında hafif karartma kullanılır.
- Skill'in önerdiği "Caveat + Quicksand" fontu ve "landing page" deseni **alınmadı**: finans verisine uymuyor.
- Koyu tema birinci sınıf: her ekran her iki temada da test edilir.

## Renk token'ları

Palet temeli: skill çıktısı "güven mavisi + kâr yeşili, koyu zemin" (`#1E40AF`, `#059669`, `#0F172A`). Tüm metin/zemin çiftleri 4.5:1 kontrast hedefler.

| Token | Açık | Koyu | Kullanım |
|---|---|---|---|
| `background` | `#F8FAFC` | `#0F172A` | Ekran zemini (saf beyaz zemin yok) |
| `surface` | `#FFFFFF` | `#192134` | Kart, sheet, tab bar |
| `surfaceMuted` | `#F1F5F9` | `#101A34` | Input zemini, ikincil buton |
| `border` | `#E2E8F0` | `rgba(255,255,255,0.08)` | Ayırıcı, input kenarı |
| `text` | `#0F172A` | `#F8FAFC` | Ana metin |
| `textSecondary` | `#475569` | `#94A3B8` | Etiket, meta |
| `primary` | `#1E40AF` | `#3B82F6` | Ana eylem, aktif sekme |
| `onPrimary` | `#FFFFFF` | `#FFFFFF` | Ana buton metni |
| `income` | `#047857` | `#34D399` | Gelir, pozitif değer |
| `expense` | `#B91C1C` | `#F87171` | Gider, negatif değer |
| `owe` | `#C2410C` | `#FB923C` | Borçlarım |
| `receivable` | `#1D4ED8` | `#60A5FA` | Alacaklarım |
| `gold` | `#A16207` | `#FBBF24` | Altın varlıklar |
| `danger` | `#DC2626` | `#EF4444` | Yıkıcı eylem (sil, sıfırla) |

Kural: bileşenlerde ham hex yok; her renk `useTheme().colors` üzerinden. Renk tek başına anlam taşımaz: gelir/gider ayrımı ayrıca işaret (+/−) veya ikonla gösterilir.

## Tipografi

- Font: sistem fontu (Roboto / SF). Opsiyonel: skill'in finans önerisi **IBM Plex Sans** (`expo-font` gerektirir; açık karar, bkz. ROADMAP).
- Tüm tutarlarda `fontVariant: ['tabular-nums']` (rakamlar hizalı).
- Ölçek: `display 32/700` (toplam bakiye) · `title 20/700` · `heading 17/600` · `body 15/400` · `label 13/500` · `caption 12/400`. Gövde metni 12'nin altına inmez.

## Boşluk, şekil, dokunma

- Boşluk ölçeği: 4 · 8 · 12 · 16 · 24 · 32. Ekran yatay kenar boşluğu 16.
- Köşe: input/buton 10, kart 16, bottom sheet üstü 24.
- Dokunma hedefi en az 44×44 dp; küçük ikonlarda `hitSlop`.
- Gölge yerine ince kenar + zemin farkı tercih edilir (koyu temada gölge görünmez).

## Etkileşim

- `Pressable` kullan, `TouchableOpacity` değil. Android'de `android_ripple`, iOS'ta basılıyken opaklık 0.7.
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
