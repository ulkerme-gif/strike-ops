# Kendi modellerini eklemek

Oyun model olmadan da tam çalışır. Daha gerçekçi görünmesi için buraya `.glb` dosyaları koyabilirsin.

## Ne tür modeller işe yarar?

**1. Silahlar** (en büyük görsel fark bunlarda): şu an oyunda AK-47, M4A4, M4A1-S, Galil AR, FAMAS, AWP, XM1014, MAC-10, MP9, Desert Eagle, Glock, Tec-9, Five-SeveN, bıçak ve molotof modelleri var. Eksik olanlar: USP-S ve yangın bombası (şimdilik Glock ve sis bombası modelinden türetiliyor).
- Format: `.glb` (glTF Binary). FBX'in varsa Blender'da aç, sonra `File → Export → glTF 2.0 (.glb)` ile dışa aktar.
- Tek parça silah modeli yeterli. Kolları oyun kendisi ekler.
- Az poligonlu (low-poly, 2–20 bin üçgen) modeller tarayıcıda en akıcı çalışır.

**2. Karakterler** (T ve CT askerleri) — `models/characters/`
- İskeletli tek `.glb` + üç atlas dokusu (`_col.jpg` renk, `_nrm.jpg` normal, `_orm.jpg` AO/pürüzlülük/metal).
- Desteklenen iskeletler: Unreal mankeni (`pelvis`, `spine_01`, `hand_r` …) ve Rigify (`DEF-spine`, `DEF-hand.R` …).
- Animasyon adları: `idle`, `walk`, `run`, `crouch`, `jump`, `death`. Kollar silahı oyunun kendi IK kodu ile tutar, ayrı silah tutma animasyonu gerekmez.

**3. Sesler** (isteğe bağlı): `.mp3` veya `.ogg` silah sesleri, patlama, bomba bip sesi.

## Nasıl bağlanır?

1. Dosyayı ilgili klasöre koy (`models/weapons/` veya `models/characters/`).
2. `js/assets-config.js` dosyasında `url` alanını ve silahlar için `hands` (kabza / el kundağı) ile `muzzle` (namlu ağzı) noktalarını ayarla. Silah modeli namlusu -Z yönüne bakacak, gerçek boyutunda (metre) olmalı.
3. Sayfayı yenile. Yüklenemeyen modelde oyun hata vermez, kodla çizilen modele döner (konsolda uyarı çıkar).

## Ücretsiz model kaynakları

- Kenney (kenney.nl): CC0, ticari kullanım dahil serbest, low-poly silah paketleri var
- Quaternius (quaternius.com): CC0, animasyonlu low-poly karakterler ve silahlar
- Poly Pizza (poly.pizza): çoğu CC0 / CC-BY
- Sketchfab: "Downloadable" filtresiyle ara. Lisansı mutlaka kontrol et (CC-BY ise isim vermek gerekir).
- Mixamo (mixamo.com): ücretsiz riglenmiş karakterler ve animasyonlar

Not: CS:GO'nun kendi modellerini (Valve'ın dosyalarını) kullanma. Telif hakkı Valve'a ait ve GitHub'da herkese açık yayınlamak sorun çıkarır.
