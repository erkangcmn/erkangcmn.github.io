// Uçuş arayüzü: üstte görev satırı, altta hız/güç/yükseklik, ekrana sabitlenen işaretler ve görev listesi.
import * as THREE from "three";
import { clamp } from "./physics";
import { MEDAL_TR, QUESTS, formatValue, medalFor, type Best, type Medal, type QuestId, type QuestState } from "./quests";

const CSS = `
.fl{--fl-ff:"Chakra Petch",system-ui,sans-serif;--fl-glass:rgba(10,10,18,.8);--fl-line:rgba(255,255,255,.12);--fl-t:env(safe-area-inset-top,0px);--fl-r:env(safe-area-inset-right,0px);--fl-b:env(safe-area-inset-bottom,0px);--fl-l:env(safe-area-inset-left,0px);color:#e9e7f2;font-family:var(--fl-ff)}
.fl,.fl *{box-sizing:border-box}
.fl[hidden],.fl [hidden]{display:none!important}
.fl>*{position:fixed;z-index:11}
.fl button{font:700 13px/1 var(--fl-ff);letter-spacing:.06em;color:#e9e7f2;background:var(--fl-glass);border:1px solid var(--fl-line);border-radius:10px;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.fl button:hover{border-color:rgba(255,176,0,.55)}
.fl button:focus-visible{outline:2px solid #ffb000;outline-offset:2px}
.fl kbd{font:700 11px/1 var(--fl-ff);color:#ffb000;margin-left:7px}
.fl .fl-pad{inset:0;z-index:4;touch-action:none;cursor:grab}
.fl .fl-top{top:calc(14px + var(--fl-t));left:calc(14px + var(--fl-l));display:flex;flex-direction:column;align-items:flex-start;gap:8px;pointer-events:none;max-width:min(360px,calc(100vw - 172px))}
.fl .fl-top>*{pointer-events:auto}
.fl .fl-q{display:grid;grid-template-columns:auto auto;align-items:baseline;gap:5px 14px;text-align:left;padding:10px 14px;min-height:44px;max-width:100%}
.fl .fl-q b{font-weight:700;font-size:15px;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fl .fl-q span{font-weight:600;font-size:13px;color:#b9b6ca;font-variant-numeric:tabular-nums;white-space:nowrap}
.fl .fl-q i{grid-column:1/-1;height:3px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}
.fl .fl-q i::after{content:"";display:block;height:100%;background:#18e0ff;transform:scaleX(var(--p,0));transform-origin:0 0;transition:transform .3s}
.fl .fl-row{display:flex;gap:6px}
.fl .fl-row button{min-width:44px;height:36px;padding:0 12px;font-size:12px}
.fl .fl-row button.on{background:#ffb000;border-color:#ffb000;color:#1c1100}.fl .fl-row button.on kbd{color:#1c1100}
.fl .fl-q{position:relative}
.fl .fl-q u{grid-column:1/-1;text-decoration:none;font:600 12px/1.3 var(--fl-ff);color:#8f8ca2;display:flex;align-items:center;gap:6px}
.fl .fl-q u i{all:unset;width:9px;height:9px;border-radius:50%;background:var(--m,rgba(255,255,255,.3));box-shadow:0 0 7px var(--m,transparent);flex:none}
.fl .fl-q u[data-m=gold]{--m:#ffc23a}.fl .fl-q u[data-m=silver]{--m:#cfd6e6}.fl .fl-q u[data-m=bronze]{--m:#d08350}
.fl .fl-live{margin:0;padding:7px 12px;border-radius:9px;background:rgba(10,10,18,.62);font:600 14px/1.35 var(--fl-ff);opacity:0;transition:opacity .25s;pointer-events:none}
.fl .fl-live.on{opacity:1}.fl .fl-live:empty{padding:0;margin-top:-8px}
.fl .fl-card{padding:12px 14px;border-radius:12px;background:var(--fl-glass);border:1px solid var(--fl-line);display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;animation:fl-in .35s cubic-bezier(.2,.9,.3,1.15)}
.fl .fl-card em{grid-row:1/3;width:38px;height:38px}
.fl .fl-card strong{font-size:14px}.fl .fl-card span{font:400 13px/1 "Press Start 2P",monospace;color:#ffb000}
.fl .fl-card small{grid-column:1/-1;font:600 12px/1.4 var(--fl-ff);color:#b9b6ca}
@keyframes fl-in{from{opacity:0;transform:translateY(-8px)}}
.fl em{display:inline-block;border-radius:50%;background:var(--m,transparent);box-shadow:inset 0 0 0 2px rgba(255,255,255,.35),inset 0 -5px 8px rgba(0,0,0,.28)}
.fl em[data-m=gold]{--m:#ffc23a}.fl em[data-m=silver]{--m:#cfd6e6}.fl em[data-m=bronze]{--m:#d08350}.fl em[data-m=""]{box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.25)}
.fl .fl-inst{left:50%;bottom:calc(18px + var(--fl-b));transform:translateX(-50%);display:flex;align-items:flex-end;gap:20px;padding:10px 20px 11px;border-radius:14px;background:linear-gradient(rgba(10,10,18,.58),rgba(10,10,18,.82));border:1px solid var(--fl-line);pointer-events:none}
.fl .fl-inst div{min-width:74px}.fl .fl-inst div:last-child{text-align:right}
.fl .fl-inst b{font:700 25px/1 var(--fl-ff);font-variant-numeric:tabular-nums}
.fl .fl-inst small{font:600 12px/1 var(--fl-ff);color:#b9b6ca;margin-left:4px}
.fl .fl-st{width:150px;height:12px;margin-bottom:5px;background:repeating-linear-gradient(105deg,rgba(255,255,255,.17) 0 8px,transparent 8px 11px);position:relative}
.fl .fl-st::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(105deg,#ffb000 0 8px,transparent 8px 11px);clip-path:inset(0 calc(100% - var(--s,1)*100%) 0 0)}
.fl .fl-st.tired::after{background:repeating-linear-gradient(105deg,#ff4a5e 0 8px,transparent 8px 11px)}
.fl .fl-help{left:50%;bottom:calc(76px + var(--fl-b));transform:translateX(-50%);margin:0;white-space:nowrap;font:600 13px/1.5 var(--fl-ff);padding:4px 14px;border-radius:9px;background:rgba(10,10,18,.55);transition:opacity .8s;pointer-events:none}
.fl .fl-help kbd{margin:0 3px 0 13px}
.fl .fl-mk{left:0;top:0;z-index:9;display:flex;flex-direction:column;align-items:center;gap:3px;width:0;pointer-events:none;will-change:transform;white-space:nowrap;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.75);font:600 12px/1.25 var(--fl-ff);transition:opacity .2s}
.fl .fl-mk svg{width:22px;height:22px;flex:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.7))}
.fl .fl-mk b{font-variant-numeric:tabular-nums;font-weight:700}
.fl .fl-mk span,.fl .fl-mk b{padding:1px 7px;background:rgba(10,10,18,.62)}.fl .fl-mk span{border-radius:6px 6px 0 0;margin-bottom:-3px}.fl .fl-mk b{border-radius:6px}.fl .fl-mk.edge span,.fl .fl-mk span:empty{display:none}.fl .fl-mk .ar{display:none}.fl .fl-mk.edge .ar{display:block}.fl .fl-mk.edge .dot{display:none}
.fl .fl-aim{left:0;top:0;z-index:9;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:1.5px solid rgba(255,255,255,.75);box-shadow:0 0 4px rgba(0,0,0,.6);pointer-events:none;will-change:transform}
.fl .fl-list{z-index:12;left:calc(14px + var(--fl-l));top:calc(14px + var(--fl-t));width:min(390px,calc(100vw - 28px));max-height:calc(100dvh - 28px - var(--fl-t) - var(--fl-b));overflow:auto;padding:16px;border-radius:16px;background:rgba(12,12,21,.94);border:1px solid var(--fl-line);box-shadow:0 24px 70px rgba(0,0,0,.5)}
.fl .fl-list header{display:flex;justify-content:space-between;align-items:center;margin:0 0 10px}
.fl .fl-list h2{margin:0;font:700 19px/1.2 var(--fl-ff)}
.fl .fl-list header button{width:44px;height:44px;font-size:16px}
.fl .fl-list .it{display:grid;grid-template-columns:26px 1fr auto;gap:3px 12px;align-items:center;width:100%;min-height:60px;margin-top:6px;padding:10px 12px;text-align:left;background:rgba(255,255,255,.045)}
.fl .fl-list .it[aria-pressed=true]{border-color:#18e0ff}
.fl .fl-list em{width:24px;height:24px;grid-row:1/3}
.fl .fl-list .it i{grid-column:2/4;font-style:normal;font:600 12px/1.4 var(--fl-ff);color:#8f8ca2;letter-spacing:0}
.fl .fl-list .it b{font-size:15px;letter-spacing:.01em}.fl .fl-list .it u{text-decoration:none;font-size:13px;color:#ffb000;font-variant-numeric:tabular-nums}
.fl .fl-list .it span{grid-column:2/4;font:500 13px/1.4 var(--fl-ff);letter-spacing:0;color:#b9b6ca;white-space:normal}
.fl .fl-stick,.fl .fl-btns{display:none}
.fl.touch .fl-stick{display:block;left:calc(22px + var(--fl-l));bottom:calc(26px + var(--fl-b));width:136px;height:136px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:radial-gradient(circle,rgba(255,255,255,.07),rgba(10,10,18,.5));touch-action:none}
.fl .fl-stick i{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffcf6a,#b87400 72%);box-shadow:0 4px 10px rgba(0,0,0,.5)}
.fl.touch .fl-btns{display:grid;grid-template-columns:64px 76px;gap:10px;align-items:end;justify-items:end;right:calc(16px + var(--fl-r));bottom:calc(24px + var(--fl-b));pointer-events:none}
.fl .fl-btns button{pointer-events:auto;border-radius:50%;width:62px;height:62px;font-size:12px;letter-spacing:.01em;touch-action:none;padding:0;background:rgba(14,14,24,.72)}
.fl .fl-btns .flap{width:76px;height:76px;font-size:14px;border-color:rgba(24,224,255,.55)}.fl .fl-btns .fire{border-color:rgba(255,110,60,.7)}.fl .fl-btns .boost{border-color:rgba(255,176,0,.6)}
.fl .fl-btns button.on{background:#ffb000;color:#1c1100}
.fl.touch .fl-help,.fl.touch .fl-aim,.fl.touch kbd{display:none}
.fl.touch .fl-row button{height:44px}
.fl.landing .fl-aim,.fl.landing .fl-btns .flap,.fl.landing .fl-btns .boost,.fl.landing .fl-btns .fire{opacity:.35}
@media (max-width:640px){.fl .fl-inst{bottom:auto;top:calc(130px + var(--fl-t));left:calc(14px + var(--fl-l));transform:none;padding:8px 12px 9px;gap:12px}.fl .fl-inst b{font-size:18px}.fl .fl-inst div{min-width:58px}.fl .fl-st{width:86px;height:10px;margin-bottom:3px}.fl .fl-live,.fl .fl-card{position:relative;top:60px}
.fl .fl-top{max-width:calc(100vw - 28px)}.fl .fl-q{max-width:calc(100vw - 190px);grid-template-columns:auto;gap:4px;padding:7px 13px}}
@media (max-height:460px){.fl .fl-inst{padding:7px 14px 8px;bottom:calc(12px + var(--fl-b));gap:14px}.fl .fl-inst b{font-size:18px}.fl .fl-st{width:100px}.fl .fl-inst div{min-width:60px}.fl.touch .fl-stick{width:122px;height:122px;bottom:calc(16px + var(--fl-b))}.fl.touch .fl-btns{bottom:calc(14px + var(--fl-b))}.fl .fl-top{display:grid;grid-template-columns:auto auto;justify-content:start;justify-items:start;max-width:calc(100vw - 190px)}.fl .fl-top[hidden]{display:none}.fl .fl-live,.fl .fl-card{grid-column:1/-1}.fl .fl-list .it{min-height:52px;padding:7px 12px}}
body.flying #brand,body.flying #chips,body.flying #help,body.flying #stick,body.flying #hoverLabel,body.flying #focusBar,body.flying #crosshair{display:none!important}
body.flying #toast{bottom:auto;top:calc(72px + env(safe-area-inset-top,0px))}
body.flying.touch #toast{bottom:auto;top:calc(176px + env(safe-area-inset-top,0px))}
@media (max-height:460px){body.flying.touch #toast{top:calc(66px + env(safe-area-inset-top,0px))}}
@media (prefers-reduced-motion:reduce){.fl *{animation:none!important;transition:none!important}}
`;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = ""): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; if (tag === "button") (e as HTMLButtonElement).type = "button"; return e; };

interface Marker { root: HTMLElement; ar: SVGElement; name: HTMLElement; num: HTMLElement; last: number; shown: boolean; sx: number; sy: number }
export type Hud = ReturnType<typeof createHud>;
export function createHud(dom: HTMLElement, isTouch: boolean, best: Best, on: { quest(id: QuestId | null): void; list(open: boolean): void; camera(): void; land(): void; hover(): void }) {
  let style = document.getElementById("fl-css"); if (!style) { style = el("style"); style.id = "fl-css"; style.textContent = CSS; document.head.append(style); }
  const root = el("section", isTouch ? "fl touch" : "fl"); root.setAttribute("aria-label", "Ejderha uçuşu"); root.hidden = true;
  const pad = el("div", "fl-pad"), top = el("div", "fl-top"), q = el("button", "fl-q", "<b></b><span></span><u data-m=\"\" hidden><i></i><em></em></u><i></i>"), row = el("div", "fl-row"), live = el("p", "fl-live"), card = el("div", "fl-card", '<em data-m=""></em><strong></strong><span></span><small></small>');
  q.setAttribute("aria-haspopup", "dialog"); q.title = "Görevler (Q)"; live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); card.hidden = true;
  const bList = el("button", "", "Görevler<kbd>Q</kbd>"), bCam = el("button", "", "Kamera<kbd>C</kbd>"), bHover = el("button", "", "Askıda<kbd>X</kbd>"), bLand = el("button", "", "<span>İn</span><kbd>E</kbd>");
  bHover.title = "Havada asılı dur (X)"; bHover.setAttribute("aria-pressed", "false"); row.append(bList, bCam, bHover, bLand); top.append(q, row, live, card);
  const inst = el("div", "fl-inst", '<div><b>0</b><small>km/sa</small></div><div class="fl-st" role="meter" aria-label="Hızlanma gücü" aria-valuemin="0" aria-valuemax="100"></div><div><b>0</b><small>m</small></div>');
  const help = el("p", "fl-help", "Fareyle yönlen<kbd>W A S D</kbd>uç<kbd>Boşluk</kbd>kanat çırp<kbd>Shift</kbd>hızlan<kbd>X</kbd>askıda dur<kbd>F</kbd>ateş"), aim = el("div", "fl-aim");
  const stick = el("div", "fl-stick", "<i></i>"), btns = el("div", "fl-btns"); stick.setAttribute("aria-hidden", "true");
  const fire = el("button", "fire", "Ateş"), boost = el("button", "boost", "Hızlan"), flap = el("button", "flap", "Kanat"), gapEl = el("span"); btns.append(gapEl, fire, boost, flap);
  const list = el("div", "fl-list"); list.setAttribute("role", "dialog"); list.setAttribute("aria-label", "Görevler"); list.hidden = true;
  const head = el("header", "", "<h2>Görevler</h2>"), close = el("button", "", "✕"); close.setAttribute("aria-label", "Listeyi kapat"); head.append(close); list.append(head);
  const items = [...QUESTS.map((d) => ({ id: d.id as QuestId | null, title: d.title, text: d.text })), { id: null as QuestId | null, title: "Serbest uçuş", text: "Görev yok, Boğaz senin." }].map((d) => {
    const b = el("button", "it", '<em data-m=""></em><b></b><u></u><span></span><i></i>'); b.children[1].textContent = d.title; b.children[3].textContent = d.text;
    if (d.id) { const q0 = QUESTS.find((x) => x.id === d.id)!; b.children[4].textContent = `Altın ${q0.unit === "m" ? "≤" : "≤"} ${formatValue(d.id, q0.limits[0])} · Gümüş ≤ ${formatValue(d.id, q0.limits[1])}`; } if (!d.id) (b.children[0] as HTMLElement).style.visibility = "hidden"; b.addEventListener("click", () => on.quest(d.id)); list.append(b); return { id: d.id, b };
  });
  const marker = (color: string, name: string): Marker => {
    const m = el("div", "fl-mk", `<svg viewBox="-11 -11 22 22" aria-hidden="true"><path class="dot" d="M0-6 6 0 0 6-6 0Z" fill="none" stroke="${color}" stroke-width="2.4"/><path class="ar" d="M0-10 7 6 0 2.5-7 6Z" fill="${color}"/></svg><span></span><b></b>`); m.children[1].textContent = name; m.hidden = true;
    return { root: m, ar: m.querySelector(".ar") as SVGElement, name: m.children[1] as HTMLElement, num: m.children[2] as HTMLElement, last: -1, shown: false, sx: 0, sy: 0 };
  };
  const hall = marker("#ff5fb4", "Proje Salonu"), goal = marker("#3fe4ff", ""); 
  root.append(pad, hall.root, goal.root, aim, top, inst, help, stick, btns, list); dom.append(root);
  // fareyle basılan düğme odağı tutmasın, yoksa Boşluk kanat yerine düğmeyi çalıştırır
  root.addEventListener("click", (e) => { if (e.detail > 0 && document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) document.activeElement.blur(); });
  q.addEventListener("click", () => on.list(true)); bList.addEventListener("click", () => on.list(true)); close.addEventListener("click", () => on.list(false)); bCam.addEventListener("click", on.camera); bHover.addEventListener("click", on.hover); bLand.addEventListener("click", on.land);

  const v = new THREE.Vector3(), spd = inst.children[0].children[0], st = inst.children[1] as HTMLElement, alt = inst.children[2].children[0], qb = q.children[0], qs = q.children[1];
  const qu = q.children[2] as HTMLElement;
  let lastSpd = -1, lastAlt = -1, lastSt = -1, lastQ = "", lastNote = "", sayT = 0, cardT = 0, helpT = 0, tick = 0, wasTired = false;
  function place(m: Marker, p: THREE.Vector3 | null, camera: THREE.PerspectiveCamera, dist: number, W: number, H: number) {
    if (!p) { if (m.shown) { m.shown = false; m.root.hidden = true; } return; }
    if (!m.shown) { m.shown = true; m.root.hidden = false; }
    v.copy(p).applyMatrix4(camera.matrixWorldInverse); const f = 1 / Math.tan(camera.fov * Math.PI / 360), behind = v.z > -0.5, z = Math.max(0.5, Math.abs(v.z));
    let x = v.x / z * f / camera.aspect, y = v.y / z * f; if (behind) { const l = Math.hypot(x, y) || 1; x = x / l * 9; y = y / l * 9; if (Math.abs(x) < 0.5) y = -9; }
    const l = 30, r = W - 30, small = W <= 640, t = small ? 190 : H < 460 ? 112 : 64, b = H - (isTouch ? (H < 460 ? 150 : 210) : 108);
    let px = (x + 1) / 2 * W, py = (1 - y) / 2 * H; const off = behind || px < l || px > r || py < t || py > b;
    if (off) { const cx = W / 2, cy = (t + b) / 2, dx = px - cx, dy = py - cy, k = Math.min(dx ? (dx > 0 ? r - cx : cx - l) / Math.abs(dx) : 1e9, dy ? (dy > 0 ? b - cy : cy - t) / Math.abs(dy) : 1e9); px = cx + dx * k; py = cy + dy * k; m.ar.style.transform = `rotate(${Math.atan2(dx, -dy).toFixed(2)}rad)`; }
    if (off && px < 330 && py < 158 && !small) py = 158; // sol üstteki görev satırını örtme
    m.sx = px; m.sy = py; m.root.classList.toggle("edge", off); m.root.style.transform = `translate(${px.toFixed(1)}px,${(py - 11).toFixed(1)}px)`;
    const n = Math.round(dist / (dist > 200 ? 10 : 1)) * (dist > 200 ? 10 : 1); if (n !== m.last) { m.last = n; m.num.textContent = `${n} m`; }
  }
  return {
    root, pad, stick, knob: stick.firstElementChild as HTMLElement, buttons: { fire, boost, flap },
    /** Biniş ve iniş dahil bütün uçuş boyunca sitenin kendi arayüzünü gizler. */
    cover(on: boolean) { document.body.classList.toggle("flying", on); },
    show(open: boolean) { root.hidden = !open; if (open) { helpT = 16; help.style.opacity = "1"; card.hidden = true; lastQ = lastNote = ""; } },
    hover(on: boolean) { bHover.classList.toggle("on", on); bHover.setAttribute("aria-pressed", String(on)); },
    landing(k: boolean, final = false) { root.classList.toggle("landing", k); bLand.firstElementChild!.textContent = k ? "Vazgeç" : "İn"; bLand.hidden = final; },
    openList(open: boolean, active: QuestId | null) {
      list.hidden = !open; top.hidden = open; q.setAttribute("aria-expanded", String(open)); if (!open) { (document.activeElement as HTMLElement | null)?.blur?.(); return; }
      for (const { id, b } of items) { b.setAttribute("aria-pressed", String(id === active)); const r = id ? best[id] : undefined; (b.children[0] as HTMLElement).dataset.m = id && r !== undefined ? medalFor(id, r) : ""; b.children[2].textContent = id && r !== undefined ? formatValue(id, r) : ""; }
      items[active ? items.findIndex((i) => i.id === active) : 0].b.focus({ preventScroll: true });
    },
    get listOpen() { return !list.hidden; },
    trap(e: KeyboardEvent) { if (e.key !== "Tab" || list.hidden) return; const f = [...list.querySelectorAll("button")], i = f.indexOf(document.activeElement as HTMLButtonElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } },
    say(text: string, sec = 3.2) { live.textContent = text; live.classList.add("on"); sayT = sec; },
    result(id: QuestId, value: number, record: boolean, old?: number) {
      const d = QUESTS.find((x) => x.id === id)!, m: Medal = medalFor(id, value); (card.children[0] as HTMLElement).dataset.m = m; card.children[1].textContent = `${d.title}: ${MEDAL_TR[m].toLocaleLowerCase("tr")} madalya`; card.children[2].textContent = formatValue(id, value);
      const [g, s] = d.limits, next = m === "gold" ? "" : `${m === "silver" ? "Altın" : "Gümüş"} için ${formatValue(id, m === "silver" ? g : s)}. `;
      const gain = record && old !== undefined ? `Yeni rekorun, ${formatValue(id, old - value)} iyileştin. ` : record ? "Yeni rekorun. " : `Rekorun ${formatValue(id, best[id] ?? value)}. `;
      card.children[3].textContent = gain + next + (isTouch ? "Yeniden denemek için Görevler'i aç." : "Yeniden denemek için R."); card.hidden = false; cardT = 9; live.textContent = ""; live.classList.remove("on"); sayT = 0;
    },
    hideCard() { card.hidden = true; },
    update(dt: number, camera: THREE.PerspectiveCamera, s: { speed: number; stamina: number; tired: boolean }, height: number, quest: QuestState, hallPos: THREE.Vector3, hallDist: number, goalPos: THREE.Vector3 | null, goalDist: number, aimPos: THREE.Vector3 | null) {
      const W = window.innerWidth, H = window.innerHeight; place(hall, hallPos, camera, hallDist, W, H); place(goal, goalPos, camera, goalDist, W, H); goal.root.style.opacity = goalDist < 32 && !goal.root.classList.contains("edge") ? "0" : "1";
      hall.root.style.opacity = goalPos && Math.abs(hall.sx - goal.sx) < 70 && Math.abs(hall.sy - goal.sy) < 46 ? "0" : "1";
      if (aimPos && !isTouch) { v.copy(aimPos).project(camera); aim.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`; } if (!isTouch) aim.hidden = !aimPos;
      if (sayT > 0 && (sayT -= dt) <= 0) live.classList.remove("on"); if (cardT > 0 && (cardT -= dt) <= 0) card.hidden = true; if (helpT > 0 && (helpT -= dt) <= 0) help.style.opacity = "0";
      if ((tick -= dt) > 0) return; tick = 0.1; // yazılar saniyede on kez
      const a = Math.round(s.speed * 3.6), b = Math.max(0, Math.round(height)), c = Math.round(s.stamina * 100); if (a !== lastSpd) spd.textContent = String((lastSpd = a)); if (b !== lastAlt) alt.textContent = String((lastAlt = b));
      if (c !== lastSt) { lastSt = c; st.style.setProperty("--s", String(c / 100)); st.setAttribute("aria-valuenow", String(c)); } if (s.tired !== wasTired) { wasTired = s.tired; st.classList.toggle("tired", s.tired); }
      const d = quest.id && QUESTS.find((x) => x.id === quest.id), frac = d ? clamp(quest.count / d.goal, 0, 1) : 0;
      const text = !d ? "Görev seç" : (quest.id === "tower" ? `%${Math.floor(frac * 100)}` : quest.id === "bridge" ? (quest.done ? formatValue("bridge", quest.value) : "") : `${quest.count}/${d.goal}`) + (d.unit === "s" ? `  ${formatValue(d.id, quest.done ? quest.value : quest.time)}` : ""), key = (d ? d.id : "") + text;
      // hangi madalyaya gidildiği uçarken görünür; süreli görevlerde bir üst madalyaya kalan da yazılır
      let note = "", m: Medal | "" = "";
      if (d) {
        const now = quest.done ? quest.value : d.unit === "m" ? Math.max(0, height) : quest.time;
        m = medalFor(d.id, now); const [g, sv] = d.limits;
        if (quest.done) note = `${MEDAL_TR[m]} madalya`;
        else if (d.unit === "m") note = m === "gold" ? "Altın yükseklikte, böyle geç" : `Altın için ${formatValue(d.id, g)} altına in`;
        else note = m === "bronze" ? "Bronz madalya" : `${m === "gold" ? "Altın" : "Gümüş"} için ${formatValue(d.id, Math.max(0, (m === "gold" ? g : sv) - now))} kaldı`;
      }
      if (key !== lastQ || note !== lastNote) {
        lastNote = note; qu.hidden = !note; if (note) { qu.dataset.m = m; (qu.children[1] as HTMLElement).textContent = note; }
      }
      if (key !== lastQ) { lastQ = key; qb.textContent = d ? d.title : "Serbest uçuş"; qs.textContent = text; q.style.setProperty("--p", String(frac)); (q.children[3] as HTMLElement).hidden = !d; }
    },
    setGoalName(n: string) { goal.name.textContent = n; },
    dispose() { root.remove(); document.body.classList.remove("flying"); document.getElementById("fl-css")?.remove(); },
  };
}
