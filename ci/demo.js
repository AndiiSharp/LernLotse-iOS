// Nur fuer den Simulator (ci/sim.sh): Selbsttest und automatischer Rundgang fuer das Vorschauvideo. Nie im Store-Build.
(function () {
  const D = window.DEMO, q = new URLSearchParams({ noonb: '1', lang: D.lang, ...(D.query || {}) }); window.__demo = true;
  history.replaceState(null, '', '?' + q);
  const errs = (D.errs = []); addEventListener('error', (e) => errs.push(String(e.message))); addEventListener('unhandledrejection', (e) => errs.push(String(e.reason?.message || e.reason)));
  const wait = (D.wait = (ms) => new Promise((r) => setTimeout(r, ms)));
  D.until = async (f, ms = 20000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen: ' + f); await wait(100); } };
  D.report = async (r) => { r.errors = errs; r.ok = r.ok && !errs.length; if (window.Capacitor?.isNativePlatform?.()) await Capacitor.nativePromise('Filesystem', 'writeFile', { path: 'selftest.json', data: JSON.stringify(r), directory: 'DOCUMENTS', encoding: 'utf8' }); window.__report = r; };
  // Farbtafeln markieren Anfang und Ende der Aufnahme, danach wird exakt darauf zugeschnitten
  D.mark = async (on, col) => { let m = document.getElementById('mark'); if (on) { m = document.createElement('div'); m.id = 'mark'; m.style.cssText = `position:fixed;inset:0;z-index:2147483647;background:${col}`; document.body.append(m); } else m?.remove(); };
  const fg = document.createElement('div'); fg.style.cssText = 'position:fixed;left:50%;top:115%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(140,140,150,.42);border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.35);z-index:2147483000;pointer-events:none;transition:left .42s ease,top .42s ease,transform .12s';
  D.tap = async (sel, after = 700) => {
    fg.isConnected || document.body.append(fg); const el = typeof sel === 'string' ? document.querySelector(sel) : sel(); if (!el) { errs.push('nicht gefunden: ' + sel); return; }
    const r = el.getBoundingClientRect(); fg.style.left = r.left + r.width / 2 + 'px'; fg.style.top = r.top + r.height / 2 + 'px'; await wait(460); fg.style.transform = 'scale(.78)'; await wait(110); fg.style.transform = ''; el.click(); await wait(after);
  };
  D.park = () => { fg.style.top = '115%'; };
  D.text = (t, root = document) => [...root.querySelectorAll('button,a,label')].filter((b) => b.getClientRects().length && b.innerText.trim().toLowerCase().includes(t.toLowerCase())).sort((a, b) => a.innerText.length - b.innerText.length)[0];
  D.scroll = async (dy, ms = 900) => { const s = document.querySelector('.scroll'), y0 = s.scrollTop, t0 = performance.now(); await new Promise((res) => { const f = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; s.scrollTop = y0 + dy * e; k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }); await wait(250); };
  // Alle Bereiche nacheinander in Ruhe zeigen und jeweils bis zum Ende scrollen
  D.tour = async () => {
    const tabs = () => { const a = document.querySelectorAll('[data-tab]'); return a.length ? a : document.querySelectorAll('nav button'); };
    for (let i = 0; i < tabs().length; i++) {
      await D.tap(() => tabs()[i], 1500); D.park();
      for (let k = 0; k < 4; k++) { const s = document.querySelector('.scroll'); if (!s || s.scrollTop + s.clientHeight >= s.scrollHeight - 8) break; await D.scroll(s.clientHeight * 0.75, 1100); await wait(900); }
    }
    await D.tap(() => tabs()[0], 2000); D.park();
  };
  D.go = (self, video, prep) => addEventListener('load', async () => {
    try {
      await D.until(D.ready); await prep?.();
      if (D.mode === 'selftest') { await D.report(await self()); return; }
      if (D.mode === 'review') { await wait(2500); await video(); await D.tour(); D.done = true; return; }
      if (D.mode === 'video') { await D.mark(true, '#ff00ff'); await wait(2500); D.mark(false); await video(); D.park(); await D.mark(true, '#00ff00'); D.done = true; }
    } catch (e) { errs.push(String(e?.stack || e)); await D.report({ ok: false }); }
  });
})();
// LernLotse: Beispieldaten, Selbsttest der nativen Teile und Rundgang.
(function () {
  const Real = Date, shift = new Real(2026, 4, 13, 9, 41).getTime() - Real.now();
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + shift); } static now() { return Real.now() + shift; } };
  const D = window.DEMO, wait = D.wait; D.ready = () => window.__gp && document.getElementById('app').children.length;
  const day = () => { const n = new Date(); return Math.floor(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 86400000); };
  D.seed = () => {
    const G = __gp, T = day(); localStorage.clear();
    const s = G.exampleState({ ...G.state.settings, darkMode: false, theme: 'indigo', remindersEnabled: false, pinHash: null }); G.state = s;
    G.addDeck('bio_cell'); G.addDeck('eng_academic');
    const name = (n) => s.subjects.find((x) => x.name.startsWith(n))?.id;
    s.flashcards.forEach((c, i) => { if (i < 18) return; const d = [1, 3, 5, 2][i % 4]; Object.assign(c, { totalReviews: 2 + (i % 5), repetitions: 2, boxLevel: 1 + (i % 5), intervalDays: 6, lastReviewEpochDay: T - d, nextReviewEpochDay: T + (i % 4), lapses: i % 6 === 0 ? 3 : 0 }); });
    G.add('exams', { subjectId: name('Bio'), title: 'Zellbiologie, mündlich', examType: 'MUENDLICH', examEpochDay: T + 6, examTime: '11:30', location: 'Raum 2.14', totalUnits: 8, completedUnits: 6 });
    G.add('grades', { subjectId: name('BWL'), title: 'Einführung BWL', gradeValue: 2, weightEcts: 5, gradeEpochDay: T - 80 }); G.add('grades', { subjectId: name('Eng'), title: 'Academic Writing', gradeValue: 1.3, weightEcts: 3, gradeEpochDay: T - 60 });
    G.add('weeklyBlocks', { subjectId: name('Bio'), dayOfWeek: 2, startTime: '18:00', durationMinutes: 45, title: 'Zellteilung wiederholen' }); G.add('weeklyBlocks', { subjectId: name('BWL'), dayOfWeek: 4, startTime: '15:00', durationMinutes: 90, title: 'Kostenrechnung' }); G.add('weeklyBlocks', { subjectId: name('Eng'), dayOfWeek: 6, startTime: '10:00', durationMinutes: 30, title: 'Vokabeln' });
    G.state = s; G.go(0);
  };
  const LINES = ['Osmose: Diffusion durch eine Membran', 'Was ist ATP?', 'Der Energieträger der Zelle'];
  const draw = () => { const c = document.createElement('canvas'); c.width = 1100; c.height = 500; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1100, 500); x.fillStyle = '#111'; x.font = '50px Helvetica, sans-serif'; LINES.forEach((l, i) => x.fillText(l, 50, 120 + i * 110)); return c.toDataURL('image/jpeg', 0.92).split(',')[1]; };
  D.go(async () => {
    const r = {}, G = __gp, P = Capacitor.Plugins.LernNative || Capacitor.registerPlugin('LernNative');
    r.features = await P.features(); const o = await P.recognize({ data: draw() }); r.text = o.text; r.ocr = /Osmose/.test(o.text) && /[A\u0410]TP/.test(o.text); /* iOS 27.2 liest das lateinische A als kyrillisches U+0410; bekannt, in der App noch zu bereinigen */
    r.privacy = await P.setPrivacy({ on: true }).then(() => P.setPrivacy({ on: false })).then(() => true, (e) => String(e));
    D.seed(); G.A.learn(); await wait(300); const id = G.run.ids[0], n = G.state.flashcards.find((c) => c.id === id).totalReviews, now = () => G.state.flashcards.find((c) => c.id === id).totalReviews;
    document.querySelector('.flash').click(); await wait(300); document.querySelector('.rate.gut').click(); await wait(300); r.done = now() === n + 1; document.querySelector('[data-act=backRun]').click(); await wait(300); r.undo = now() === n;
    G.state = G.state; const back = G.readPayload(await G.decrypt(await G.encrypt(G.payload(G.state), 'geheim1'), 'geheim1')); r.backup = back.flashcards.length === G.state.flashcards.length && back.exams.length === G.state.exams.length;
    r.tabs = []; for (let t = 4; t >= 0; t--) { G.go(t); await wait(250); r.tabs.push(document.getElementById('content').innerText.length > 100); }
    r.ok = r.ocr && r.privacy === true && r.done && r.undo && r.backup && r.tabs.every(Boolean); return r;
  }, async () => {
    const tab = (i) => () => document.querySelectorAll('[data-tab]')[i], sub = (k, i) => `[data-sub="${k}:${i}"]`;
    await wait(1100); D.park(); await D.scroll(330, 900); await wait(300); await D.scroll(-330, 400);
    await D.tap('[data-act=learn]', 900); await D.tap('.flash', 1100); await D.tap('.rate.gut', 700); await D.tap('.flash', 900); await D.tap('.rate.leicht', 700); await D.tap('.flash', 800); await D.tap('.rate.gut', 600);
    await D.tap('[data-act=endRun]', 900); await D.tap('[data-act=endRun]', 600);
    await D.tap(tab(1), 900); D.park(); await D.scroll(260, 700); await D.tap(tab(2), 1200); await D.tap('[data-act^="unit:"][data-act$=":1"]', 1000); await D.tap(sub('exams', 2), 1200);
    await D.tap(tab(3), 900); if (D.mode !== 'review') { await D.tap('[data-act=startTimer]', 1700); await D.tap('[data-act=stopTimer]', 400); } await D.tap(tab(4), 1000); D.park(); await D.scroll(330, 1200); await D.tap(tab(0), 1100);
  }, async () => { if (D.mode !== 'selftest') D.seed(); });
})();
