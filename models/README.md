# Kendi modellerini eklemek

Oyun model olmadan da tam çalışır. Daha gerçekçi görünmesi için buraya `.glb` dosyaları koyabilirsin.

## Ne tür modeller işe yarar?

**1. Silahlar** (en büyük görsel fark bunlarda): AK-47, M4A1, AWP, Desert Eagle, Glock, USP-S, MP9, bıçak.
- Format: `.glb` (glTF Binary). FBX'in varsa Blender'da aç, sonra `File → Export → glTF 2.0 (.glb)` ile dışa aktar.
- Tek parça silah modeli yeterli. Kolları oyun kendisi ekler.
- Az poligonlu (low-poly, 2–20 bin üçgen) modeller tarayıcıda en akıcı çalışır.

**2. Karakterler** (T ve CT askerleri)
- Riglenmiş (iskeletli) `.glb` önerilir. Animasyon adlarında `idle`, `run` veya `walk`, `death` geçerse oyun bunları otomatik oynatır.
- Mixamo'dan (ücretsiz) karakter ve animasyon indirip Blender'da tek `.glb` dosyasında birleştirebilirsin.

**3. Sesler** (isteğe bağlı): `.mp3` veya `.ogg` silah sesleri, patlama, bomba bip sesi.

## Nasıl bağlanır?

1. Dosyayı bu klasöre koy, örneğin `models/ak47.glb`.
2. `js/assets-config.js` dosyasında ilgili satırın `url` alanını doldur:
   ```js
   ak47: { url: 'models/ak47.glb', length: 0.88, rot: [0, Math.PI, 0], offset: [0, 0, 0] },
   ```
   - `length`: silahın metre cinsinden boyu. Model buna göre otomatik ölçeklenir.
   - `rot`: namlu ekranın içine (-Z yönüne) bakmıyorsa burayı çevir. Genelde `[0, Math.PI, 0]` veya `[0, Math.PI / 2, 0]` olur.
   - `offset`: kabza elin içine oturmuyorsa ince ayar.
3. Sayfayı yenile. Yüklenemeyen modelde oyun hata vermez, prosedürel modele döner (konsolda uyarı çıkar).

## Ücretsiz model kaynakları

- Kenney (kenney.nl): CC0, ticari kullanım dahil serbest, low-poly silah paketleri var
- Quaternius (quaternius.com): CC0, animasyonlu low-poly karakterler ve silahlar
- Poly Pizza (poly.pizza): çoğu CC0 / CC-BY
- Sketchfab: "Downloadable" filtresiyle ara. Lisansı mutlaka kontrol et (CC-BY ise isim vermek gerekir).
- Mixamo (mixamo.com): ücretsiz riglenmiş karakterler ve animasyonlar

Not: CS:GO'nun kendi modellerini (Valve'ın dosyalarını) kullanma. Telif hakkı Valve'a ait ve GitHub'da herkese açık yayınlamak sorun çıkarır.
