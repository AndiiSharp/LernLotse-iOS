// Symbole, Farbableitung und Rückgängig-Meldung (ohne Abhängigkeiten).
const P = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>', paw: '<ellipse cx="7" cy="9" rx="1.7" ry="2.3"/><ellipse cx="12" cy="6.6" rx="1.7" ry="2.4"/><ellipse cx="17" cy="9" rx="1.7" ry="2.3"/><path d="M12 12c-3 0-5.5 3-5.5 5.2 0 1.600 1.200 2.300 2.500 2.300 1.200 0 1.800-.6 3-.6s1.800.6 3 .6c1.300 0 2.500-.7 2.500-2.300C17.500 15 15 12 12 12z"/>',
  heart: '<path d="M12 20s-7.500-4.600-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>', coins: '<circle cx="12" cy="12" r="8.500"/><path d="M15 8.800A4 4 0 1 0 15 15.200M7.500 11h5M7.500 13.200h5"/>', book: '<path d="M5 5.500A1.500 1.500 0 0 1 6.500 4H19v13H6.500A1.500 1.500 0 0 0 5 18.500zM5 18.500A1.500 1.500 0 0 0 6.500 20H19"/>', folder: '<path d="M3.500 7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h8a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 17.500z"/>',
  trash: '<path d="M5 7h14M10 4h4M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>', edit: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>', camera: '<path d="M4 8.500A1.500 1.500 0 0 1 5.500 7H8l1.500-2h5L16 7h2.500A1.500 1.500 0 0 1 20 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500z"/><circle cx="12" cy="13" r="3.300"/>', image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.500"/><path d="M4.500 17l5-4 3 2.500 3-3 4.500 4"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>', flame: '<path d="M12 3c1 3.500 5 5.500 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C10.500 8 10.500 5.500 12 3z"/>', food: '<path d="M4 12h16a8 8 0 0 1-4 6.500H8A8 8 0 0 1 4 12zM9 8.500c0-1.500 1-1.500 1-3M14 8.500c0-1.500 1-1.500 1-3"/>', pill: '<rect x="3.500" y="8.500" width="17" height="7" rx="3.500" transform="rotate(-40 12 12)"/><path d="M9.700 9.700l4.600 4.600"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', plus: '<path d="M12 5v14M5 12h14"/>', alert: '<path d="M12 4l9 15.500H3zM12 10v4.500M12 17v.1"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>', leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 14-11 14-1.500 0-3-.5-4-2M5 19c2-4 5-7 9-9"/>', calendar: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>', chart: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>', bag: '<path d="M6 8h12l1 12H5zM9 8V7a3 3 0 0 1 6 0v1"/>', plane: '<path d="M3.500 13l17-8-5 15-3.500-6z"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', bolt: '<path d="M13 3L5 13.500h6L10 21l8-10.500h-6z"/>', car: '<path d="M4 16v-4l2-5.500h12l2 5.500v4zM4 12h16M7 16v2.500M17 16v2.500"/>', fuel: '<path d="M5 20V5.500A1.500 1.500 0 0 1 6.500 4h6A1.500 1.500 0 0 1 14 5.500V20M4 20h11M5 11h9M14 13h2v3.500a1.500 1.500 0 0 0 3 0V9l-3-3"/>', tool: '<path d="M14.500 6.500a4 4 0 0 1 5 5L17 9.500 14.500 12l-2-2zM12.500 11.500l-8 8"/>', star: '<path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>', more: '<circle cx="5.500" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.500" cy="12" r="1"/>', share: '<path d="M12 15V4M8 7.500L12 4l4 3.500M6 12v7.500h12V12"/>', box: '<path d="M4 8l8-4 8 4v8.500l-8 4-8-4zM4 8l8 4 8-4M12 12v8.500"/>', cards: '<rect x="4" y="8" width="13" height="11" rx="2"/><path d="M8 5h11a1 1 0 0 1 1 1v9"/>', play: '<path d="M7 5l12 7-12 7z"/>', list: '<path d="M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1"/>',
};
export const icon = (n) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || P.more) + '</svg>';

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** Verschiebt eine Farbe so weit Richtung Schwarz oder Weiß, bis der geforderte Kontrast zum Grund erreicht ist. */
export function readable(color, ground, min = 4.6) { const to = lum(ground) > .4 ? '#000000' : '#ffffff'; for (let t = 0; t <= 1; t += .04) { const c = mix(color, to, t); if (contrast(c, ground) >= min) return c; } return to; }

export function theme({ accent, accent2, lightBg, darkBg, darkCard, dark, highContrast, reducedMotion }) {
  const bg = dark ? (highContrast ? '#000000' : darkBg) : highContrast ? '#ffffff' : lightBg, card = dark ? (highContrast ? '#101010' : darkCard) : '#ffffff';
  const text = dark ? '#f4f6f5' : mix(accent, '#101418', .88), a = readable(accent, card, highContrast ? 7 : 4.8), h1 = readable(accent, '#ffffff', 5.2);
  const v = { '--bg': bg, '--surface': card, '--surface-2': card, '--text': text, '--muted': readable(mix(text, card, .38), bg, highContrast ? 7 : 4.8), '--accent': a, '--accent-2': readable(accent2, card, 3.2), '--on': contrast('#ffffff', a) >= 4.5 ? '#ffffff' : '#0a1512',
    '--border': mix(card, text, dark ? .16 : .1), '--tint': mix(card, a, .13), '--soft': mix(card, text, .07), '--field': dark ? mix(card, '#000000', .25) : mix(bg, '#ffffff', .4), '--hero-1': h1, '--hero-2': mix(h1, '#000000', .34) };
  const d = document.documentElement; for (const [k, x] of Object.entries(v)) d.style.setProperty(k, x);
  d.classList.toggle('dark', dark); d.style.colorScheme = dark ? 'dark' : 'light'; document.body.classList.toggle('light', !dark); document.body.classList.toggle('reduced-motion', !!reducedMotion);
  try { window.Capacitor?.Plugins?.StatusBar?.setStyle({ style: dark ? 'DARK' : 'LIGHT' }); } catch {}
}

let timer;
export function notify(msg, undo) {
  const r = document.getElementById('toast-root'); r.innerHTML = '<div class="toast" role="status"><span></span></div>'; const t = r.firstChild; t.firstChild.textContent = msg;
  const hide = () => { if (t.isConnected) r.innerHTML = ''; };
  if (undo) { const b = document.createElement('button'); b.textContent = 'Rückgängig'; b.dataset.undo = ''; b.onclick = () => { hide(); undo(); }; t.append(b); }
  clearTimeout(timer); timer = setTimeout(hide, undo ? 7000 : 2800);
}
/** Zahl aus einem Eingabefeld (Komma oder Punkt). Leere und ungültige Eingaben ergeben die Vorgabe, nie still 0. */
export function num(v, def = 0) { const s = String(v ?? '').trim().replace(',', '.'); if (!s) return def; const n = Number(s); return Number.isFinite(n) ? n : def; }

/** Holt den aktiven Eintrag jeder waagerechten Auswahl ins Bild (nach dem Neuzeichnen stünde sie sonst wieder am Anfang). */
export function revealActive(root = document) { for (const e of root.querySelectorAll('.chip-row .chip.active')) { const p = e.parentElement, a = e.getBoundingClientRect(), b = p.getBoundingClientRect(); p.scrollLeft += a.left - b.left - (b.width - a.width) / 2; } }
