# Toyotetsu Türkiye — 25. Yıl Kitabı (İnteraktif 3D Dijital Flipbook)

**Sonsuza Dek Parlayan Yıldız — Toyotetsu Türkiye 25 Yaşında** kitabının tamamen kendi içinde çalışan (**self-contained**, harici CDN bağımlılığı olmayan) 3D sert kapaklı dijital kitap sürümüdür.

## Özellikler
- **Tam Sert Kapaklı Kitap Deneyimi (278 Sayfa):**
  - Sayfa `0`: Ön Kapak (tekil sert kapak)
  - Sayfa `1`: Ön İç Kapak (koyu lacivert cilt kağıdı dokusu)
  - Sayfalar `2–275`: Kitap iç sayfaları (`1–274`, sol/sağ karşılıklı sayfa hizası birebir korunmuştur)
  - Sayfa `276`: Arka İç Kapak
  - Sayfa `277`: Arka Kapak (tekil sert kapak)
- **Harici Bağımlılık Yok & Çevrimdışı Uyumlu:** Özel `FlipBookEngine` 3D sayfa çevirme motoru (`650 ms` yumuşak sayfa geçişi, tıklama ve sürükleme desteği) sayesinde hiçbir harici kütüphane/CDN gerektirmez.
- **Varsayılan Açık İçindekiler Paneli:** Masaüstü ekranlarda (`>= 1024px`) sol kenarda kapatılabilir **İçindekiler** paneliyle açılır; ayrıca sayfa kaydırıcı, doğrudan sayfa numarası girişi (`1–274`), büyütülmüş dokunmatik/masaüstü kontrolleri, `1.85x` yakınlaştırma ve tam ekran modu sunar.

## GitHub Pages'e Yeniden Yükleme (`LV5Death/flipbook`)
Silinen repoyu yeniden yayınlamak için GitHub üzerinde **`flipbook`** adıyla yeni ve boş (**Public**, README/gitignore eklemeden) bir depo oluşturduktan sonra aşağıdaki komutları çalıştırın:

```powershell
cd "C:\Users\gulec\Desktop\Workspaces\Toyotetsu\25. Yıl Kitabı Lansman Akışı\PDF Flipbook\toyotetsu-25-yil-flipbook"
git push -u origin main
```

Ardından GitHub deponuzda **Settings → Pages → Build and deployment**:
- **Source:** `Deploy from a branch`
- **Branch:** `main` / `/ (root)` seçip **Save** butonuna basın.

Yayın adresi ~1 dakika içinde yeniden **https://lv5death.github.io/flipbook/** adresinde aktif olacaktır.
