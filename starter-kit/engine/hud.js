// Game HUD built from DOM + CSS, in the reference's production style: cream "sticker" pills with
// ink outlines, heavy rounded type, a raised active state. Animation is set per frame from the
// deterministic clock (no CSS transitions), so captures are reproducible.
const FONT_BASE = '/node_modules/@fontsource/rubik/files/rubik-latin-';

const CSS = `
@font-face { font-family: 'Rubik'; font-weight: 500; src: url('${FONT_BASE}500-normal.woff2') format('woff2'); }
@font-face { font-family: 'Rubik'; font-weight: 700; src: url('${FONT_BASE}700-normal.woff2') format('woff2'); }
@font-face { font-family: 'Rubik'; font-weight: 800; src: url('${FONT_BASE}800-normal.woff2') format('woff2'); }
@font-face { font-family: 'Rubik'; font-weight: 900; src: url('${FONT_BASE}900-normal.woff2') format('woff2'); }
:root { --ink: #1F1B33; --paper: #FFF8EC; --accent: #FFC93C; }
.hud { position: absolute; inset: 0; pointer-events: none; font-family: 'Rubik', system-ui, sans-serif; color: var(--ink); }
.hud * { box-sizing: border-box; }
.pill { position: absolute; display: flex; align-items: center; gap: 10px; background: var(--paper); border: 3px solid var(--ink);
  border-radius: 999px; box-shadow: 0 5px 0 rgba(31,27,51,0.92); white-space: nowrap; }
.hud-counter { left: 32px; top: 30px; height: 54px; padding: 0 22px 0 14px; font-weight: 800; font-size: 27px; letter-spacing: 0.5px; transform-origin: 30% 50%; }
.hud-counter svg { width: 30px; height: 30px; }
.hud-level { left: 32px; top: 96px; height: 38px; padding: 0 18px; font-weight: 700; font-size: 17px; }
.hud-title { position: absolute; left: 0; right: 0; top: 150px; text-align: center; }
/* Outlined display type: a stroked copy sits behind a clean fill copy (paint-order is unreliable on HTML text). */
.outlined { position: relative; display: inline-block; font-weight: 900; font-size: 76px; letter-spacing: 1.5px; line-height: 1.1; }
.outlined .o-stroke { position: absolute; left: 0; top: 0; color: var(--ink); -webkit-text-stroke: 9px var(--ink); text-shadow: 0 7px 0 rgba(31,27,51,0.6); }
.outlined .o-fill { position: relative; color: #fff; }
.hud-caption { left: 50%; bottom: 162px; height: 52px; padding: 0 30px; font-weight: 700; font-size: 23px; transform: translateX(-50%); }
.hud-abilities { position: absolute; left: 50%; bottom: 34px; display: flex; gap: 16px; transform: translateX(-50%); }
.key { position: relative; width: 142px; height: 62px; background: var(--paper); border: 3px solid var(--ink); border-radius: 18px;
  box-shadow: 0 5px 0 rgba(31,27,51,0.92); display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; }
.key b { font-weight: 800; font-size: 20px; letter-spacing: 0.6px; line-height: 1; }
.key i { font-style: normal; font-weight: 600; font-size: 13px; opacity: 0.75; margin-top: 5px; letter-spacing: 0.4px; }
.key .stripe { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; }
.hud-endcard { position: absolute; left: 0; right: 0; top: 0; bottom: 0; display: flex; flex-direction: column; align-items: center; padding-top: 168px; gap: 22px; }
.hud-endcard h1 { margin: 0; font-weight: 900; }
.hud-endcard h1 .outlined { font-size: 70px; }
.hud-endcard .stat, .hud-endcard .cta { position: relative; height: 54px; padding: 0 28px; font-weight: 700; font-size: 23px; }
.hud-endcard .cta { background: var(--accent); font-weight: 800; }
.hud-brand { position: absolute; right: 36px; bottom: 40px; }
.hud-brand .outlined { font-weight: 800; font-size: 18px; letter-spacing: 3px; }
.hud-brand .o-stroke { -webkit-text-stroke: 6px var(--ink); text-shadow: none; }
.vertical .hud-title { top: 260px; }
.vertical .hud-title .outlined { font-size: 64px; }
.vertical .hud-brand { top: 40px; right: 36px; bottom: auto; }
.vertical .hud-endcard { padding-top: 300px; }
.vertical .hud-endcard h1 { max-width: 960px; text-align: center; }
.vertical .hud-endcard h1 .outlined { font-size: 58px; }
.vertical .hud-caption { bottom: 200px; }
.vertical .hud-abilities { bottom: 70px; }
/* Key art lockup: the same type system as the HUD, composed for a poster/thumbnail. */
.keyart-lockup { position: absolute; left: 96px; bottom: 92px; display: flex; flex-direction: column; gap: 14px; }
.keyart-lockup.compact { left: 64px; top: 52px; bottom: auto; }
.keyart-lockup.compact .outlined { font-size: 72px; }
.keyart-lockup .outlined { font-size: 112px; letter-spacing: 3px; }
.keyart-lockup .o-stroke { -webkit-text-stroke: 14px var(--ink); text-shadow: 0 10px 0 rgba(31,27,51,0.6); }
.keyart-lockup .ka-sub { align-self: flex-start; position: relative; height: 54px; padding: 0 26px; font-weight: 800; font-size: 22px; letter-spacing: 1px; }
.vertical .keyart-lockup { left: 0; right: 0; bottom: 240px; align-items: center; }
.vertical .keyart-lockup .outlined { font-size: 92px; text-align: center; }
.vertical .keyart-lockup .ka-sub { align-self: center; }
`;

/** Poster/thumbnail title lockup in the HUD's type system. Lines of `title` split on \n. */
export function createLockup(stage, { title = '', subtitle = '', compact = false } = {}) {
  if (!document.getElementById('encore-hud-css')) {
    const style = el('style', null, document.head, CSS);
    style.id = 'encore-hud-css';
  }
  const root = el('div', 'hud' + (stage.offsetHeight > stage.offsetWidth ? ' vertical' : ''), stage);
  const box = el('div', 'keyart-lockup' + (compact ? ' compact' : ''), root);
  title.split('\n').forEach((line) => el('div', null, box, outlined(line)));
  if (subtitle) el('div', 'pill ka-sub', box, subtitle);
  return root;
}

/** Pass to run({ fonts: HUD_FONTS }) so captures never start on a fallback font. */
export const HUD_FONTS = ['500 20px Rubik', '700 20px Rubik', '800 20px Rubik', '900 20px Rubik'];

export const ICONS = {
  gem: (fill = '#FFB938', light = '#FFE9A8') => `<svg viewBox="0 0 32 32"><path d="M16 2 L28 13 L16 30 L4 13 Z" fill="${fill}" stroke="#1F1B33" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 2 L21 13 L16 30 L11 13 Z" fill="${light}" opacity="0.75"/><path d="M4 13 H28" stroke="#1F1B33" stroke-width="2" /></svg>`,
};

const outlined = (text) => `<span class="outlined"><span class="o-stroke">${text}</span><span class="o-fill">${text}</span></span>`;

function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

/**
 * createHUD(stage, { icon, total, level, abilities:[{label,key,accent,fill}], brand })
 * Returns setters to call every frame from render(t).
 */
export function createHUD(stage, { icon = ICONS.gem(), level = '', abilities = [], brand = 'ENCORE STUDIO' } = {}) {
  if (!document.getElementById('encore-hud-css')) {
    const style = el('style', null, document.head, CSS);
    style.id = 'encore-hud-css';
  }
  const root = el('div', 'hud', stage);
  if (stage.offsetHeight > stage.offsetWidth) root.classList.add('vertical');
  const counter = el('div', 'pill hud-counter', root, `${icon}<span></span>`);
  const counterText = counter.querySelector('span');
  const levelTag = el('div', 'pill hud-level', root, level);
  const title = el('div', 'hud-title', root, '');
  const caption = el('div', 'pill hud-caption', root, '');
  const bar = el('div', 'hud-abilities', root);
  const keys = abilities.map((a) => {
    const k = el('div', 'key', bar, `<b>${a.label}</b><i>${a.key}</i><span class="stripe" style="background:${a.accent}"></span>`);
    k.dataset.fill = a.fill || '#BDF0FF';
    return k;
  });
  const end = el('div', 'hud-endcard', root, '<h1></h1><div class="pill stat"></div><div class="pill cta"></div>');
  const brandEl = el('div', 'hud-brand', root, outlined(brand));
  const setOutlined = (node, text) => { if (node.dataset.text !== text) { node.dataset.text = text; node.innerHTML = outlined(text); } };
  const show = (e, a) => { e.style.opacity = a.toFixed(3); e.style.visibility = a > 0.001 ? 'visible' : 'hidden'; };

  return {
    root,
    setVisible(v) { root.style.display = v ? '' : 'none'; },
    setCounter(text, pop = 0) {
      counterText.textContent = text;
      counter.style.transform = `scale(${(1 + 0.22 * Math.sin(Math.PI * Math.min(1, pop)) * (1 - pop * 0.3)).toFixed(4)})`;
    },
    setLevel(text, alpha = 1) { levelTag.textContent = text; show(levelTag, alpha); },
    setTitle(text, alpha = 0, rise = 0) {
      setOutlined(title, text);
      show(title, alpha);
      title.style.transform = `translateY(${(rise * 24).toFixed(2)}px) scale(${(0.92 + 0.08 * Math.min(1, alpha * 1.4)).toFixed(4)})`;
    },
    setCaption(text, alpha = 0) {
      caption.textContent = text;
      show(caption, alpha);
      caption.style.transform = `translateX(-50%) translateY(${((1 - alpha) * 14).toFixed(2)}px)`;
    },
    setAbility(activeIndex, pulse = 0) {
      keys.forEach((k, i) => {
        const on = i === activeIndex;
        k.style.background = on ? k.dataset.fill : '';
        k.style.transform = on ? `translateY(${(-10 - 3 * pulse).toFixed(2)}px) scale(${(1.06 + 0.03 * pulse).toFixed(4)})` : '';
      });
    },
    setBar(alpha = 1) { show(bar, alpha); },
    setHudChrome(alpha = 1) { show(counter, alpha); show(levelTag, alpha); },
    setEndCard({ headline = '', stat = '', cta = '' } = {}, alpha = 0) {
      setOutlined(end.querySelector('h1'), headline);
      end.querySelector('.stat').textContent = stat;
      end.querySelector('.cta').textContent = cta;
      show(end, alpha);
      const kids = end.children;
      for (let i = 0; i < kids.length; i++) {
        const a = Math.max(0, Math.min(1, alpha * 1.6 - i * 0.25));
        kids[i].style.transform = `translateY(${((1 - a) * 18).toFixed(2)}px)`;
        kids[i].style.opacity = a.toFixed(3);
      }
    },
    setBrand(alpha = 1) { show(brandEl, alpha); },
  };
}
