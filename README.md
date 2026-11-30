# Toyotetsu Türkiye — 25. Yıl Kitabı (İnteraktif Dokunmatik Flipbook)

**Sonsuza Dek Parlayan Yıldız — Toyotetsu Türkiye 25 Yaşında** kitabının [StPageFlip (`page-flip@2.0.7`)](https://nodlik.github.io/StPageFlip/) altyapısıyla hazırlanmış, sert kapakları (ön kapak, iç kapaklar ve arka kapak) iç sayfalarla tam kitap akışında birleştirilmiş dokunmatik dijital kitap yayınıdır.

## Özellikler
- **Tam Sert Kapaklı Kitap Deneyimi (278 Sayfa):**
  - Sayfa `0`: Ön Kapak (tekil sert kapak)
  - Sayfa `1`: Ön İç Kapak (koyu lacivert cilt kağıdı dokusu)
  - Sayfalar `2–275`: Kitap iç sayfaları (`1–274`, sol/sağ karşılıklı sayfa hizası birebir korunmuştur)
  - Sayfa `276`: Arka İç Kapak
  - Sayfa `277`: Arka Kapak (tekil sert kapak)
- **LG StanbyME (`27ART10AKPL` / webOS `6.4.2-31` / Chromium 79) Uyumlu:**
  - ES2018 uyumlu saf JavaScript ve Chromium 79 uyumlu CSS ile sıfır derleme (no-build) statik yapı.
  - Kayar pencereli akıllı görsel belleği sayesinde 278 sayfa aynı anda RAM'de tutulmaz; webOS dahili tarayıcısında akıcı dokunmatik performans sunar.
  - Sürükleyerek sayfa çevirme, **İçindekiler** çekmecesi, sayfa kaydırıcı, **1.85x Yakınlaştır & Sürükle** ve **Tam Ekran** modu.

## GitHub Pages'e Yükleme
Bu klasör halihazırda `main` dalında commitlenmiş temiz bir Git deposudur. GitHub üzerinde yeni ve boş bir depo oluşturduktan sonra aşağıdaki komutları çalıştırın:

```powershell
cd "C:\Users\gulec\Desktop\Workspaces\Toyotetsu\25. Yıl Kitabı Lansman Akışı\PDF Flipbook\toyotetsu-25-yil-flipbook"
git remote add origin https://github.com/<KULLANICI_ADINIZ>/<DEPO_ADINIZ>.git
git push -u origin main
```

Ardından GitHub deponuzda **Settings -> Pages -> Build and deployment**:
- **Source:** `Deploy from a branch`
- **Branch:** `main` / `/ (root)` seçip kaydedin.

Yayın adresi 1–2 dakika içinde `https://<KULLANICI_ADINIZ>.github.io/<DEPO_ADINIZ>/` adresinde aktif olacaktır.

## LG StanbyME (`27ART10AKPL`) Dokunmatik Kiosk Kullanımı
1. Cihazın web tarayıcısından GitHub Pages URL'sini açın.
2. Sağ alt köşedeki **Tam Ekran** düğmesine dokunarak tarayıcı çubuklarını gizleyin.
3. Sayfaları köşeden veya kenardan parmağınızla sürükleyerek, sağ/sol oklarla ya da alt çubuktaki **İçindekiler** menüsünden gezinebilirsiniz.
4. Küçük yazıları okumak için **Yakınlaştır** düğmesine dokunup sayfayı parmağınızla kaydırabilirsiniz.
