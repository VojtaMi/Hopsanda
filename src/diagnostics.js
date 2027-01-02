// Výpis pro hledání chyb na cizím telefonu: hráč pošle snímek obrazovky. Na telefonu je pod výzvou k otočení a po pádu grafiky, s ?diagnostika v adrese pořád.

/** V čem je stránka otevřená. Prohlížeče uvnitř aplikací často neumí celou obrazovku ani otočení. */
export function browserName(ua) {
  const apps = [[/Instagram/, 'Instagram'], [/FBAN\/Messenger|FB_IAB\/(Orca|MESSENGER)|MessengerForiOS/i, 'Messenger'], [/FBAN|FBAV|FB_IAB/, 'Facebook nebo Messenger'], [/; wv\)/, 'neznámá aplikace']];
  const app = apps.find(([re]) => re.test(ua));
  if (app) return `uvnitř aplikace: ${app[1]}`;
  const known = [[/SamsungBrowser\/([\d]+)/, 'Samsung Internet'], [/EdgA?(?:iOS)?\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/(?:CriOS|Chrome)\/(\d+)/, 'Chrome'], [/(?:FxiOS|Firefox)\/(\d+)/, 'Firefox'], [/Version\/([\d.]+).*Safari/, 'Safari']];
  for (const [re, name] of known) { const m = ua.match(re); if (m) return `${name} ${m[1]}`; }
  return /iPhone|iPad/.test(ua) ? 'nejspíš uvnitř aplikace' : 'neznámý';
}

export class Diagnostics {
  constructor(box) {
    this.box = box;
    this.read = () => ['Hra: načítá se']; // řádky o stavu hry, main.js je doplní
    this.always = new URLSearchParams(location.search).has('diagnostika');
    this.turns = 0; this.resizes = 0; this.taps = 0; this.frames = 0; this.error = ''; this.screen = 'zatím nezkoušeno';
    this.portrait = innerHeight > innerWidth;
    addEventListener('resize', () => {
      this.resizes++;
      const portrait = innerHeight > innerWidth;
      if (portrait !== this.portrait) { this.portrait = portrait; this.turns++; }
    });
    addEventListener('pointerdown', () => { this.taps++; }, true);
    addEventListener('error', (e) => { if (e.message) this.error = e.message; });
    addEventListener('unhandledrejection', (e) => { this.error = String(e.reason?.message ?? e.reason); });
    box.classList.toggle('always', this.always);
    setInterval(() => { if (getComputedStyle(box).display !== 'none') this.draw(); }, 500);
  }
  draw() {
    const o = screen.orientation;
    this.box.textContent = [
      `Prohlížeč: ${browserName(navigator.userAgent)}`,
      `Obraz: ${this.portrait ? 'na výšku' : 'na šířku'}, ${innerWidth} × ${innerHeight}, displej ${screen.width} × ${screen.height}`,
      `Natočení: ${o ? `${o.type} ${o.angle}°` : `${globalThis.orientation ?? '?'}°`}`,
      `Obraz se otočil: ${this.turns}×, změna velikosti: ${this.resizes}×`,
      `Celá obrazovka: ${this.screen}`,
      ...this.read(),
      `Ťuknutí: ${this.taps}, snímků: ${this.frames}, čas: ${new Date().toLocaleTimeString('cs')}`,
      `Chyba: ${this.error || 'žádná'}`,
      navigator.userAgent,
    ].join('\n');
  }
}
