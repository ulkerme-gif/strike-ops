// de_liman — Konteyner limanı
// Izgara karakterleri (hücre = 2 m):
//  #  duvar          .  zemin            a / b  bomba bölgesi     t / k  T / CT doğma
//  c  alçak sandık   C  yüksek sandık    o  variller            1 2 3  yükseltilmiş zemin (0.4/0.8/1.2 m)
//  =  alçak duvar    s  kum torbası      n  konteyner           N  üst üste iki konteyner
//  v  araç           p  ağaç / palmiye   f  çeşme               w  su (geçilmez)
export default {
  id: 'liman', name: 'Liman', code: 'de_liman', desc: 'Konteyner limanı',
  theme: 'harbor', seed: 4321,
  menuCam: { r: 1.45, h: 62 },   // menü kamerası vinçlerin dışından dolaşsın
  grid: [
    '#####################################www', // 0
    '#################kkkkkkkNNNNcc.......www', // 1
    '##...........####kkkkkkk.....aaaaaN..www', // 2
    '##.bbbbbbcb......kkkkkkk.....aaaaaN..www', // 3
    '##.bCbbbbbb.............c....annnaa..www', // 4
    '##.bbbbbbbb..####........n...aaaaaa..www', // 5
    '##.bbbbbbbbC.####........nNN.aaaaCa..www', // 6
    '##.bbbbccbb..#####....####NN.caaaaa..www', // 7
    '##.obbbbbbb..#####........NN.......o.www', // 8
    '##.....................C..NN.........www', // 9
    '##....==..c...............N...NNNc...www', // 10
    '##...........#####............NNN....www', // 11
    '###...############nnnnn.......NNN...cwww', // 12
    '#......###########.......NN.c.NNN.c..www', // 13
    '#......###########.......NN...NNNs...www', // 14
    '#..c...###########.......NN...NNN....www', // 15
    '#..................v...ss.....NNN..ccwww', // 16
    '#..................v.................www', // 17
    '#......###########.........o.........www', // 18
    '#....C.###########...c........NNN....www', // 19
    '#......###########............NNNo...www', // 20
    '#......###########....c.......NNN...cwww', // 21
    '#.o....###########..########..NNN....www', // 22
    '#......###########..########..NNN.C..www', // 23
    '#......###########..########..NNN....www', // 24
    '#...c..###########............NNN....www', // 25
    '##............=..........=...........www', // 26
    '##........c....tttttttttt...C......c.www', // 27
    '##.............tttttttttt............www', // 28
    '##.....#######.tttttttttt.####.......www', // 29
    '##.....#######............####.......www', // 30
    '#####################################www', // 31
  ],
  // tavan / kemer kutuları (hücre koordinatı, dahil)
  roofs: [
    { c0: 2, r0: 2, c1: 12, r1: 4, y0: 5.6, y1: 6.1 },     // depo çatısı (aralarda ışıklık)
    { c0: 2, r0: 6, c1: 12, r1: 8, y0: 5.6, y1: 6.1 },
    { c0: 2, r0: 10, c1: 12, r1: 11, y0: 5.6, y1: 6.1 },
    { c0: 14, r0: 9, c1: 17, r1: 10, y0: 3.3, y1: 6.4 },   // ofis koridoru
    { c0: 8, r0: 16, c1: 16, r1: 17, y0: 3.2, y1: 6.4 },   // alt tünel
  ],
  // tabelalar: c,r yürünebilir hücre; dir = tabelanın asıldığı duvar yönü
  signs: [
    { c: 12, r: 2, dir: 'N', text: 'B', color: '#c9a227' },
    { c: 35, r: 1, dir: 'N', text: 'A', color: '#c9a227' },
    { c: 2, r: 13, dir: 'W', text: 'B', arrow: '↑', color: '#c9a227' },
    { c: 33, r: 25, dir: 'W', text: 'A', arrow: '↑', color: '#c9a227' },
    { c: 14, r: 9, dir: 'N', text: 'B', arrow: '←', color: '#c9a227' },
    { c: 18, r: 13, dir: 'W', text: 'ORTA', color: '#2a4f8a' },
    { c: 14, r: 3, dir: 'N', text: 'CT', color: '#2a4f8a' },
    { c: 2, r: 27, dir: 'W', text: 'T', color: '#a0601c' },
  ],
  // botların tuttuğu noktalar ve T saldırı yolları (hücre)
  spots: {
    holdA: [
      { c: 33, r: 3, look: [34.5, 10] },
      { c: 29, r: 3, look: [28, 10] },
      { c: 35, r: 5, look: [35, 12] },
      { c: 28, r: 5, look: [28, 10] },
    ],
    holdB: [
      { c: 10, r: 9, look: [4, 12] },
      { c: 4, r: 2, look: [4, 12] },
      { c: 11, r: 4, look: [13, 9.5] },
      { c: 6, r: 9, look: [13.5, 9.5] },
    ],
    holdMid: [
      { c: 19, r: 8, look: [19.5, 20] },
      { c: 16, r: 10, look: [25, 9.5] },
    ],
    routes: {
      A: [
        [[34, 26], [35, 18], [34, 11]],               // iskele
        [[19, 21], [24, 17], [28, 11]],               // orta → rampa
      ],
      B: [
        [[4, 26], [4, 14], [4, 12]],                  // batı yolu
        [[18, 21], [14, 17], [8, 17], [4, 14]],       // alt tünel
        [[19, 21], [21, 14], [16, 9], [13, 9]],       // ofis koridoru
      ],
    },
  },
  // ek süsler (harita dışı manzara vb.)
  props: [
    { type: 'crane', x: 88, z: 16, rot: 0 },
    { type: 'crane', x: 88, z: 50, rot: 0 },
    { type: 'ship', x: 240, z: 50, rot: 0.15 },
    { type: 'ship', x: 320, z: -90, rot: -0.4 },
  ],
};
