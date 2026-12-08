// Klavye + fare + dokunmatik girişleri tek bir duruma toplar
export class Input {
  constructor(G) {
    this.G = G;
    this.keys = new Set();
    this.lookX = 0; this.lookY = 0;
    this.fire = false; this.alt = false;
    this.edges = new Set();
    this.wheel = 0;
    this.touch = { moveX: 0, moveY: 0, fire: false, alt: false, crouch: false, use: false, walk: false };
    this.touchSlot = null; this.touchGtype = null;
    this.isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    this.ctrlCrouch = this.isMac;
    this.bind();
  }

  bind() {
    const G = this.G;
    window.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Tab') e.preventDefault();
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.ctrlKey && this.ctrlCrouch && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR'].includes(e.code)) e.preventDefault();
      if (G.hud && G.hud.buyOpen) {
        if (e.code === 'KeyB' || e.code === 'Escape') { G.hud.toggleBuy(false); e.preventDefault(); return; }
        // satın alma kısayolları (rakamlar + menüde yazan harfler); eşleşmezse tuş oyuna gider (WASD vb.)
        const k = e.key.length === 1 ? e.key : null;
        if (k && /[0-9]/.test(k)) { G.hud.buyKey(k); return; }
        if (k && !['w', 'a', 's', 'd'].includes(k.toLowerCase()) && G.hud.buyKey(k)) return;
      }
      if (!this.keys.has(e.code)) this.edges.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.fire = false; this.alt = false; });
    document.addEventListener('mousemove', e => {
      if (document.pointerLockElement) { this.lookX += e.movementX || 0; this.lookY += e.movementY || 0; }
    });
    document.addEventListener('mousedown', e => {
      if (!document.pointerLockElement) return;
      if (e.button === 0) { this.fire = true; this.edges.add('Mouse0'); }
      if (e.button === 2) { this.alt = true; this.edges.add('Mouse2'); }
    });
    document.addEventListener('mouseup', e => {
      if (e.button === 0) this.fire = false;
      if (e.button === 2) this.alt = false;
    });
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('wheel', e => {
      if (document.pointerLockElement) this.wheel += Math.sign(e.deltaY);
    }, { passive: true });
  }

  // ---------------- Dokunmatik (tablet / telefon) ----------------
  setupTouch() {
    const G = this.G;
    document.body.classList.add('touch');
    const $ = id => document.getElementById(id);

    // Kayan joystick: sol bölgede nereye dokunursan orada açılır
    const zone = $('joy-zone'), joy = $('joy'), knob = $('joy-knob');
    let joyId = null, cx = 0, cy = 0;
    const R = 62;
    const place = (x, y) => { cx = x; cy = y; joy.style.left = (x - 75) + 'px'; joy.style.top = (y - 75) + 'px'; joy.style.bottom = 'auto'; };
    const joyMove = t => {
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) {
        // joystick parmağı takip etsin
        const k = (l - R) / l; cx += dx * k; cy += dy * k; place(cx, cy);
        dx = t.clientX - cx; dy = t.clientY - cy;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const jx = dx / R, jy = dy / R;
      const mag = Math.min(1, Math.hypot(jx, jy));
      this.touch.moveX = Math.abs(jx) > 0.12 ? jx : 0;
      this.touch.moveY = Math.abs(jy) > 0.12 ? -jy : 0;
      this.touch.walk = mag < 0.55; // hafif itme = sessiz yürüme
    };
    zone.addEventListener('touchstart', e => {
      e.preventDefault();
      if (joyId !== null) return;
      const t = e.changedTouches[0];
      joyId = t.identifier;
      place(t.clientX, t.clientY);
      joy.classList.add('active');
      joyMove(t);
      G.audio.init();
    }, { passive: false });
    zone.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyId) joyMove(t); }, { passive: false });
    const joyEnd = e => {
      for (const t of e.changedTouches) if (t.identifier === joyId) {
        joyId = null; this.touch.moveX = this.touch.moveY = 0; this.touch.walk = false;
        knob.style.transform = ''; joy.classList.remove('active');
        joy.style.left = ''; joy.style.top = ''; joy.style.bottom = '';
      }
    };
    zone.addEventListener('touchend', joyEnd); zone.addEventListener('touchcancel', joyEnd);

    // Nişan: sağ bölge ve ATEŞ tuşu sürüklenebilir
    const lookers = new Map();
    const addLook = (el, onDown, onUp) => {
      el.addEventListener('touchstart', e => {
        e.preventDefault();
        for (const t of e.changedTouches) lookers.set(t.identifier, { x: t.clientX, y: t.clientY });
        if (onDown) onDown();
        G.audio.init();
      }, { passive: false });
      el.addEventListener('touchmove', e => {
        e.preventDefault();
        for (const t of e.changedTouches) {
          const L = lookers.get(t.identifier); if (!L) continue;
          const k = 2.2 * (G.settings.touchSens || 1);
          this.lookX += (t.clientX - L.x) * k; this.lookY += (t.clientY - L.y) * k;
          L.x = t.clientX; L.y = t.clientY;
        }
      }, { passive: false });
      const end = e => { for (const t of e.changedTouches) lookers.delete(t.identifier); if (onUp) onUp(); };
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    };
    addLook($('look-zone'), () => { if (G.game && G.game.player && !G.game.player.alive) this.edges.add('Mouse0'); });
    const fireBtn = $('t-fire');
    addLook(fireBtn, () => { this.touch.fire = true; this.edges.add('Mouse0'); fireBtn.classList.add('on'); }, () => { this.touch.fire = false; fireBtn.classList.remove('on'); });
    const altBtn = $('t-alt');
    addLook(altBtn, () => { this.touch.alt = true; this.edges.add('Mouse2'); altBtn.classList.add('on'); }, () => { this.touch.alt = false; altBtn.classList.remove('on'); });

    const btn = (id, down, up) => {
      const b = $(id);
      b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); down(e); G.audio.init(); }, { passive: false });
      const end = e => { e.preventDefault(); b.classList.remove('on'); if (up) up(); };
      b.addEventListener('touchend', end, { passive: false }); b.addEventListener('touchcancel', end, { passive: false });
      // fareyle de tıklanabilsin (iPad + mouse)
      b.addEventListener('mousedown', e => { e.preventDefault(); down(e); setTimeout(() => up && up(), 120); });
    };
    btn('t-jump', () => this.edges.add('Space'));
    btn('t-crouch', () => { this.touch.crouch = !this.touch.crouch; $('t-crouch').classList.toggle('lock', this.touch.crouch); });
    btn('t-reload', () => this.edges.add('KeyR'));
    btn('t-use', () => { this.touch.use = true; }, () => { this.touch.use = false; });
    btn('t-buy', () => G.hud.toggleBuy());
    btn('t-score', () => { this.touchScore = !this.touchScore; });
    btn('t-pause', () => G.pause(true));

    // Silah çubuğu (HUD tarafından doldurulur)
    $('t-weapons').addEventListener('touchstart', e => {
      const b = e.target.closest('button'); if (!b) return;
      e.preventDefault();
      this.touchSlot = +b.dataset.slot;
      this.touchGtype = b.dataset.g || null;
      G.audio.init();
    }, { passive: false });
    $('t-weapons').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      this.touchSlot = +b.dataset.slot; this.touchGtype = b.dataset.g || null;
    });
  }

  // Bu karenin giriş durumu
  frame() {
    const k = this.keys, e = this.edges, t = this.touch;
    const crouchKey = k.has('KeyC') || (this.ctrlCrouch && (k.has('ControlLeft') || k.has('ControlRight')));
    const mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + t.moveX;
    const my = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + t.moveY;
    let slot = null;
    for (const [code, s] of [['Digit1', 1], ['Digit2', 2], ['Digit3', 3], ['Digit4', 4], ['Digit5', 5]]) if (e.has(code)) slot = s;
    if (this.touchSlot) slot = this.touchSlot;
    const f = {
      moveX: Math.max(-1, Math.min(1, mx)), moveY: Math.max(-1, Math.min(1, my)),
      lookX: this.lookX, lookY: this.lookY,
      fire: this.fire || t.fire, firePressed: e.has('Mouse0'),
      alt: this.alt || t.alt, altPressed: e.has('Mouse2'),
      jumpPressed: e.has('Space'),
      crouch: crouchKey || t.crouch,
      walk: k.has('ShiftLeft') || k.has('ShiftRight') || (t.walk && (t.moveX || t.moveY)),
      reloadPressed: e.has('KeyR'),
      use: k.has('KeyE') || t.use,
      slot, gtype: this.touchGtype, lastPressed: e.has('KeyQ'), wheel: this.wheel,
      buyPressed: e.has('KeyB'),
      scoreboard: k.has('Tab') || !!this.touchScore,
    };
    this.lookX = 0; this.lookY = 0; this.wheel = 0;
    this.touchSlot = null; this.touchGtype = null;
    e.clear();
    return f;
  }

  reset() {
    this.keys.clear(); this.fire = false; this.alt = false; this.edges.clear(); this.lookX = this.lookY = 0;
    this.touch.fire = false; this.touch.alt = false; this.touch.use = false;
  }
}
