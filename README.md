# STRIKE OPS

Tarayıcıda çalışan, CS:GO tarzı birinci şahıs nişancı oyunu:
- **Botlara karşı** 1v1'den 5v5'e maç
- **Çok oyunculu**: oda kodu ile arkadaşlarınla oyna. Boş yerleri botlar doldurur.
- Bomba kurma ve imha etme, ekonomi, satın alma menüsü, sprey deseni, HE/flaş/sis/molotof bombaları, radar, skor tablosu
- **Tablet desteği**: kayan joystick, sürükleyerek nişan alma, silah çubuğu, nişan yardımı, isteğe bağlı otomatik ateş
- **19 silah + 5 bomba**, hepsi gerçek 3B modellerle (aşağıdaki tabloya bak)

Build adımı yok. Bu klasörün içeriğini bir GitHub reposunun köküne koyup GitHub Pages'i açman yeterli.

---

## GitHub Codespaces ile yükleme

1. GitHub'da yeni bir repo aç (örn. `strike-ops`). "Add a README" kutusunu işaretle, böylece repo boş kalmaz.
2. Repo sayfasında **Code → Codespaces → Create codespace on main**.
3. `strike-ops.zip` dosyasını Codespace'in sol taraftaki dosya listesine sürükle.
4. Alttaki terminale şunları yapıştır:

```bash
unzip -o strike-ops.zip && rm strike-ops.zip
git add -A
git commit -m "STRIKE OPS: çok oyunculu + tablet kontrolleri"
git push
```

5. GitHub Pages'i aç: repo → **Settings → Pages** → Source: `Deploy from a branch`, Branch: `main` / `(root)` → **Save**.
   Ya da Codespaces terminalinden:

```bash
gh api -X POST "repos/$GITHUB_REPOSITORY/pages" -f "source[branch]=main" -f "source[path]=/"
```

   (Bu komut yetki hatası verirse Settings ekranından aç, sonuç aynı.)

6. 1–2 dakika sonra oyun açılır: `https://KULLANICI_ADIN.github.io/strike-ops/`

**Güncelleme yaparken** yeni zip'i yine köke at, aynı 3 git komutunu çalıştır. Değişiklik birkaç dakika içinde siteye yansır. Eski sürüm görünürse sayfayı yenile; Safari'de gerekirse sekmeyi kapatıp yeniden aç.

**Codespaces içinde denemek için:**

```bash
python3 -m http.server 8000
```

Sonra alttaki **Ports** sekmesinden 8000 numaralı portu tarayıcıda aç.

---

## Çok oyunculu nasıl oynanır?

1. Bir kişi **Çok oyunculu → ODA KUR** der. Ekranda 4 harfli bir oda kodu çıkar (örn. `KX7Q`).
2. Diğerleri aynı siteyi açar, **Çok oyunculu** sekmesinde kodu yazıp **KATIL**'a basar.
   "Linki kopyala" ile `...?oda=KX7Q` linkini de gönderebilirsin, açan kişide kod hazır gelir.
3. Herkes lobide **T'ye geç / CT'ye geç** ile takımını seçer.
4. Host (odayı kuran) bot zorluğunu, takım boyutunu ve raunt sayısını seçip **MAÇI BAŞLAT**'a basar. Boş yerleri botlar doldurur.

Teknik notlar:
- Bağlantı WebRTC ile doğrudan cihazlar arasında kurulur. İlk tanışma için ücretsiz PeerJS sunucusu (0.peerjs.com) kullanılır, ayrıca sunucu kurman gerekmez.
- Maçı **host'un cihazı yönetir** (botlar, raunt, hasar). Host'un ekranı açık ve sekme önde kalmalı. Uygulamayı arka plana atarsa oyun herkes için donar.
- **Kopmalara karşı:** Bağlantı koparsa (ör. kodu paylaşmak için WhatsApp'a geçince iPhone/iPad sayfayı uyutur) oyuncu kendiliğinden yeniden bağlanır; ekranın üstünde "yeniden bağlanılıyor" yazar. Host kopan oyuncunun yerini lobide 3 dakika, maçta 90 saniye saklar; oyuncu dönünce aynı takımda, maç sürüyorsa kaldığı yerden devam eder. Sayfa yenilense bile odaya geri döner. "Odadan çık" ile ayrılan oyuncunun yeri hemen boşalır.
- En sorunsuz bağlantı aynı Wi-Fi'de olur. Farklı ağlarda da genelde çalışır, ama bazı mobil operatör ağlarında bağlantı kurulamayabilir. O durumda `js/net-config.js` dosyasına bir TURN sunucusu eklenebilir.
- Oda en fazla 10 kişiliktir (host + 9). Maç devam ederken yeni oyuncu katılamaz. Host maç sonunda **Lobiye dön** derse yeni gelenler katılabilir.

## Kontroller

**Klavye + fare**

| Tuş | İşlev |
|---|---|
| WASD | Hareket |
| Fare | Nişan (oyuna tıklayınca fare kilitlenir) |
| Sol tık | Ateş |
| Sağ tık | AWP dürbünü / bıçakta ağır darbe / bombada yakın atış |
| Boşluk | Zıpla (havada eğilirsen daha yükseğe çıkarsın) |
| C (Mac'te Ctrl da olur) | Eğil |
| Shift | Yürü (ayak sesi çıkarmaz) |
| R | Şarjör değiştir |
| 1 / 2 / 3 / 4 / 5 | Ana silah / tabanca / bıçak / bombalar / C4 |
| Q | Son kullanılan silah |
| E (basılı tut) | Bomba kur (T) / imha et (CT) |
| B | Satın alma menüsü (menüdeyken düğmelerde yazan tuşlarla da alınır: 1–9 silahlar, Y/U zırh, K kit, G/F/V/T bombalar) |
| Tab | Skor tablosu |
| Esc | Duraklat |

**Tablet / telefon** (otomatik açılır; Ayarlar → Kontrol'den değiştirilebilir)
- **Sol yarı**: dokunduğun yerde joystick açılır. Hafif itersen sessiz yürürsün.
- **Sağ yarı**: sürükleyerek nişan al. ATEŞ tuşuna basılı tutarken de sürükleyebilirsin.
- **Alt çubuk**: silaha veya bombaya dokunarak değiştir.
- **E**: bomba kurulabilecek ya da imha edilebilecek yerde kırmızı parlar ("KUR" / "İMHA"). Basılı tut.
- **İkinci tuş**: silaha göre değişir (AWP'de DÜRBÜN, bıçakta AĞIR, bombada YAKIN atış).
- **Ayarlar**: dokunmatik hassasiyet, tuş boyutu, nişan yardımı (düşmanın üstünde nişan yavaşlar), otomatik ateş.
- iPad'e klavye ve fare bağlıysa **Ayarlar → Kontrol → Klavye + fare** seç.

## Performans ve pil (iPad)

Tablette oyun kendiliğinden **hafif modda** çalışır:
- Ekranın tam piksel yoğunluğu yerine bir piksel bütçesiyle çizer; oyun yavaşlarsa çözünürlüğü kendisi düşürür (%62'ye kadar), açılınca geri yükseltir.
- Kare hızı 60'ta sabit; menüde ve lobide 30, duraklatınca 20 FPS (ekran değişmezken pil harcanmaz).
- Sahnede nokta ışığı yok (namlu ve yangın parlaması sadece efekt olarak), zemin dokusu daha az okunur, silah dokuları 512, karakter dokuları 1024 piksel.
- Ekranda görünmeyen karakterlerin iskelet animasyonu atlanır, uzaktakiler yarım hızda güncellenir.
- Bütün silah ve efektlerin gölgelendiricileri yükleme ekranında hazırlanır; maç ortasında yeni bir silah ya da bomba ilk kez görününce takılma olmaz.

**Ayarlar → Kare hızı**: `30` seçersen işlemci ve ekran kartı yarı yarıya az çalışır, pil belirgin şekilde daha uzun gider (görüntü biraz daha az akıcı olur). **FPS göster** açıkken ekranın üstünde anlık FPS ve çözünürlük yazar.
Tablette en akıcı sonuç için **Grafik: Düşük** önerilir; Orta/Yüksek gölgeleri açar.

## Silahlar

Fiyatlar ve değerler CS2'den uyarlandı (`js/config.js`). Tuş = satın alma menüsündeki kısayol.

| Tuş | T | CT | Fiyat | Not |
|---|---|---|---|---|
| 1 | Glock-18 | USP-S | $200 | başlangıç tabancası |
| 2 | Tec-9 | Five-SeveN | $500 | koşarken isabetli, zırhı iyi deler |
| 3 | Desert Eagle | Desert Eagle | $700 | tek atışta kafa |
| 4 | MAC-10 | MP9 | $1050 / $1250 | leş başı $600 |
| 5 | Galil AR | FAMAS | $1800 / $2050 | ucuz tüfek (yarım alım turları) |
| 6 | AK-47 | M4A4 | $2700 / $2900 | |
| 7 | — | M4A1-S | $2900 | susturuculu, 20 mermi, daha isabetli |
| 8 | XM1014 | XM1014 | $2000 | pompalı: tek atışta 6 saçma, fişekler tek tek dolar (ateş edince dolum kesilir), leş başı $900 |
| 9 | AWP | AWP | $4750 | |
| T | Molotof | Yangın Bombası | $400 / $500 | yere çarpınca 7 sn yanan alan; sis bombası söndürür |

**Molotof / yangın bombası**
- Duvardan seker, yere ya da bir kutunun üstüne çarptığı an kırılır. 2 saniye yere değmezse havada söner.
- ~5,5 m çapında alan 7 saniye yanar; içinde duran saniyede 40 hasar alır (zırh korumaz). Takım arkadaşına zarar vermez, atana verir.
- Sis bombası yangının üstüne atılırsa yangın söner; sisin içine atılan molotof hiç tutuşmaz. Suya düşen de söner.
- Botlar yangının içindeyse dışarı kaçar, yolları yanıyorsa sönmesini bekler.

## Dosya yapısı

```
index.html            Oyun sayfası ve arayüz
css/style.css         HUD, menü, lobi ve dokunmatik stilleri
js/config.js          TÜM sayılar: silah hasarları, fiyatlar, süreler, bot zorlukları
js/net-config.js      Çok oyunculu bağlantı ayarları (STUN/TURN, paket hızı)
js/assets-config.js   İsteğe bağlı 3D model / ses dosyaları
js/map.js             Haritayı ızgaradan kuran kod
js/maps/              Haritalar (kumtepe, liman, kasaba) — ASCII ızgara, kolayca düzenlenir
js/themes.js          Harita temaları: malzemeler, ışık, gökyüzü, süs yoğunlukları
js/decor.js           Pencere, kapı, tente, tel, konteyner, araç, ağaç, vinç vb. süsler
js/game.js            Raunt, ekonomi, bomba, takım stratejisi, ağ senkronu
js/net.js             Oda kurma / katılma (PeerJS)
js/netchars.js        Ağdaki oyuncuların temsilleri
js/bots.js            Bot yapay zekâsı
js/player.js          Oyuncu hareketi, silahlar, nişan yardımı
js/rig.js             İskeletli karakterler: animasyon karışımı, kolların silahı tutması (IK)
js/input.js           Klavye, fare ve dokunmatik girişler
lib/                  Three.js ve PeerJS (yerel kopya)
models/weapons/       Silah modelleri (.glb)
models/characters/    T, CT ve birinci şahıs kollar (.glb + atlas dokuları)
textures/             Harita dokuları (Poly Haven, 1K)
```

## Haritalar

Menüde (ve çok oyunculu lobide host'un ekranında) **Harita** satırından seçilir. Seçince arka plandaki önizleme de değişir.

| Harita | Ortam | A bölgesi | B bölgesi |
|---|---|---|---|
| **Kumtepe** (de_kumtepe) | çöl kasabası | açık alan, uzun A ve kedi yolu | tünellerin ucundaki avlu |
| **Liman** (de_liman) | konteyner limanı, deniz kenarı | rıhtımdaki konteyner sahası | çatılı depo (ışıklıklardan güneş sızar) |
| **Kasaba** (de_kasaba) | Akdeniz kasabası, akşamüstü | çeşmeli kilise meydanı | doğudaki pazar |

Her harita kendi ışığı, gökyüzü, malzemeleri ve süsleriyle gelir: pencereler, panjurlar, kapılar, tenteler, balkonlar, saksılar, elektrik telleri, çamaşır ipleri, kiremit çatılar, palmiyeler/serviler, arabalar, konteynerler, vinçler, gemiler, çan kulesi.

### Yeni harita eklemek

1. `js/maps/` içindeki bir dosyayı kopyala (örneğin `kasaba.js` → `yeni.js`), `id`, `name`, `code` alanlarını değiştir.
2. `grid` dizisini düzenle. Her karakter 2×2 metrelik bir hücre:
   `#` duvar, `.` zemin, `a`/`b` bomba bölgeleri, `t`/`k` doğma noktaları, `c`/`C` sandık, `o` varil, `1 2 3` yükseltilmiş zemin,
   `=` alçak duvar, `s` kum torbası, `n`/`N` konteyner (tek / iki kat), `v` araç, `p` ağaç, `f` çeşme, `w` su.
3. `theme` alanı ortamı seçer: `desert`, `harbor` veya `town` (`js/themes.js`).
4. `spots` botların tuttuğu noktaları ve T'lerin saldırı yollarını, `roofs` tünel/kemer tavanlarını belirler.
5. `js/maps/index.js` listesine ekle. Menü düğmesi kendiliğinden çıkar. Botlar yolu otomatik bulur.

## Silah modelleri

`models/weapons/` klasöründeki silahlar senin gönderdiğin FBX dosyalarından dönüştürüldü:
- Dokular küçültülüp GLB dosyasının içine gömüldü.
- Ağır modeller sadeleştirildi (Glock 75 bin → 14 bin üçgen, bıçak 76 bin → 12 bin, sis 53 bin → 6 bin, Galil 28 bin → 12 bin, Benelli 25 bin → 11 bin).
- Hepsinin yönü ve ölçüsü düzeltildi.

| Silah | Kaynak |
|---|---|
| AK-47, M4A1, AWP, MP9, Desert Eagle, Glock-17 | gönderilen FBX + dokular |
| Tec-9, MAC-10, Galil AR, FAMAS | gönderilen FBX + dokular (MAC-10'un şarjörü kabzaya yerleştirildi, FAMAS'a pişirilmiş AO eklendi) |
| M4A4 | Zbroyar Z-15 (AR-15 ailesi); 15 ayrı doku tek dokuya (atlas) toplandı |
| Five-SeveN | gönderilen FBX; dokuları gelmediği için parça parça renk + Blender'da pişirilmiş gölge (AO) |
| XM1014 | Benelli M4 Super 90 (gerçek XM1014 budur); dokusu gelmediği için mat siyah + pişirilmiş AO |
| Molotof | molotov.fbx + dokular; elde ve havada fitili yanar |
| Yangın Bombası | ayrı model yok: sis bombası modeli kırmızıya boyandı |
| M4A1-S | M4 modeli + susturucu |
| Bıçak | Format.fbx (karambit) |
| HE, flaş (M84), sis | gönderilen FBX + dokular |
| C4 | sale.zip içindeki bomb.fbx |
| USP-S | ayrı model yok: Glock modeli + susturucu |

Kabza, el kundağı ve namlu noktaları `js/assets-config.js` içinde. Bir silahı değiştirmek istersen GLB'yi aynı adla değiştirmen yeterli.
Repo herkese açık olduğu için modellerin lisanslarını (CC0 / CC-BY / ücretsiz kullanım) kontrol et.

## Karakterler

| Takım | Model | Not |
|---|---|---|
| T | SK_Military_Survivalist | gönderilen dokularla; ~11 bin üçgen |
| CT | Special Force (Better FBX) | dokuları gelmediği için renkler kodla üretildi; ~13 bin üçgen |
| Birinci şahıs kollar | Survivalist paketindeki FPS kolları | CT'de kollar koyu laciverte boyandı |

- Animasyonlar Basic_Demo_Animations'tan: bekleme, yürüme, koşma, çömelerek yürüme, zıplama, ölme. CT'nin kendi koşu/yürüme animasyonları kullanıldı, diğerleri Unreal iskeletinden CT iskeletine aktarıldı.
- Kollar silahı her karede **IK** ile tutuyor: sağ el kabzada, sol el el kundağında; nişan yukarı/aşağı eğilince gövde ve silah da eğiliyor.
- Yan ve geri yürürken bacaklar hareket yönüne döner, gövde nişan yönünde kalır.
- Special Force'un doku klasörünü (`Boots Color.jpg`, `SpecialForce-Coat-Color.jpg` vb.) gönderirsen CT'ye gerçek dokuları eklenir.

## Harita dokuları

`textures/` klasöründeki dokular Poly Haven'dan (CC0): kum (`dense_sand`), taş duvar (`rock_embedded_concrete_wall`), sıva (`damaged_plaster`), beton duvar (`concrete_wall_009`), bomba bölgesi zemini (`concrete_floor_worn_001`), platformlar (`wood_textured_concrete`), ahşap (`weathered_brown_planks`). Sandık dokusu tahtalardan üretildi. Dosyalar silinirse harita kodla üretilen dokulara döner.
