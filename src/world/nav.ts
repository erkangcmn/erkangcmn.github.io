// Hayvanların yol bulması: engellerden kurulan açıklık ızgarası, kareye bölünmüş A* ve ip germe ile yumuşatma.
// THREE'ye bağlı değildir; Node'da tek başına sınanabilir.

export type Rect = readonly number[]; // [x0, x1, z0, z1]
export type Disc = readonly number[]; // [x, z, r]
/** Dönük kutu: merkez, y dönüşü ve yerel sınırlar. */
export interface Obb { x: number; z: number; ry: number; x0: number; x1: number; z0: number; z1: number }
export interface NavInput {
  bounds: { x0: number; x1: number; z0: number; z1: number };
  boxes: readonly Rect[]; circles: readonly Disc[]; obbs?: readonly Obb[];
  /** Araba yolu mu? Yol yalnızca dik geçilir. */
  road?: (x: number, z: number) => boolean;
  /** Yaya geçidi gibi karşıya geçmesi ucuz x aralığı. */
  zebra?: { x0: number; x1: number };
  /** Engel listesinde bulunmayan ek engeller (sokak modülü verirse). */
  isFree?: (x: number, z: number, r: number) => boolean;
  cell?: number; radii: readonly number[];
}
export interface Waypoint { x: number; z: number; /** Bu noktadan sonraki parça yolun üstünden geçer. */ kerb: boolean }
export interface PathTicket { state: "wait" | "ok" | "fail"; path: Waypoint[]; x0: number; z0: number; x1: number; z1: number; r: number; cancelled: boolean }

const CAP = 1.5; // bundan uzak engellerin mesafesi önemsiz
const BUCKET = 2;

export class NavGrid {
  readonly b: NavInput["bounds"]; readonly cell: number; readonly nx: number; readonly nz: number;
  readonly dist: Float32Array; readonly roadCell: Uint8Array;
  private src: NavInput; private bnx: number; private bnz: number; private buckets: number[][] = [];
  private regions = new Map<number, Int32Array>(); private mainRegion = new Map<number, number>();
  private queue: PathTicket[] = []; private job: PathTicket | null = null;
  private g: Float32Array; private f: Float32Array; private from: Int32Array; private stamp: Int32Array; private closed: Int32Array;
  private heap: Int32Array; private heapN = 0; private run = 0; private goal = 0; private start = 0;

  constructor(src: NavInput) {
    this.src = src; this.b = src.bounds; const c = (this.cell = src.cell ?? 0.25), b = this.b;
    this.nx = Math.max(1, Math.round((b.x1 - b.x0) / c)); this.nz = Math.max(1, Math.round((b.z1 - b.z0) / c));
    const n = this.nx * this.nz; this.dist = new Float32Array(n); this.roadCell = new Uint8Array(n);
    this.g = new Float32Array(n); this.f = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Int32Array(n); this.closed = new Int32Array(n); this.heap = new Int32Array(n * 4);
    // engelleri 2 m'lik kovalara dağıt: açıklık sorgusu yalnızca yakındakilere bakar
    this.bnx = Math.ceil((b.x1 - b.x0) / BUCKET); this.bnz = Math.ceil((b.z1 - b.z0) / BUCKET);
    for (let i = 0; i < this.bnx * this.bnz; i++) this.buckets.push([]);
    const put = (id: number, x0: number, x1: number, z0: number, z1: number) => {
      const i0 = Math.max(0, Math.floor((x0 - CAP - b.x0) / BUCKET)), i1 = Math.min(this.bnx - 1, Math.floor((x1 + CAP - b.x0) / BUCKET));
      const k0 = Math.max(0, Math.floor((z0 - CAP - b.z0) / BUCKET)), k1 = Math.min(this.bnz - 1, Math.floor((z1 + CAP - b.z0) / BUCKET));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) this.buckets[k * this.bnx + i].push(id);
    };
    const { boxes, circles, obbs = [] } = src;
    boxes.forEach((q, i) => put(i, q[0], q[1], q[2], q[3]));
    circles.forEach((q, i) => put(1000 + i, q[0] - q[2], q[0] + q[2], q[1] - q[2], q[1] + q[2]));
    obbs.forEach((q, i) => { const R = Math.hypot(Math.max(-q.x0, q.x1), Math.max(-q.z0, q.z1)); put(2000 + i, q.x - R, q.x + R, q.z - R, q.z + R); });
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) {
      const x = this.cx(i), z = this.cz(k), id = k * this.nx + i;
      let d = this.clear(x, z); if (d > 0 && src.isFree && !src.isFree(x, z, 0.1)) d = 0;
      this.dist[id] = d; this.roadCell[id] = src.road && src.road(x, z) ? 1 : 0;
    }
    for (const r of src.radii) this.label(r);
  }
  cx(i: number) { return this.b.x0 + (i + 0.5) * this.cell; }
  cz(k: number) { return this.b.z0 + (k + 0.5) * this.cell; }
  private id(x: number, z: number) {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor((x - this.b.x0) / this.cell))), k = Math.min(this.nz - 1, Math.max(0, Math.floor((z - this.b.z0) / this.cell)));
    return k * this.nx + i;
  }
  /** En yakın engele ya da sınıra uzaklık (içerideyse eksi), en çok CAP. */
  clear(x: number, z: number): number {
    const b = this.b; let d = Math.min(CAP, x - b.x0, b.x1 - x, z - b.z0, b.z1 - z); if (d <= 0) return d;
    const i = Math.min(this.bnx - 1, Math.floor((x - b.x0) / BUCKET)), k = Math.min(this.bnz - 1, Math.floor((z - b.z0) / BUCKET)), list = this.buckets[k * this.bnx + i], s = this.src;
    for (let n = 0; n < list.length; n++) {
      const id = list[n]; let q: number;
      if (id >= 2000) { const o = s.obbs![id - 2000], c = Math.cos(o.ry), w = Math.sin(o.ry), dx = x - o.x, dz = z - o.z; q = rectDist(dx * c - dz * w, dx * w + dz * c, o.x0, o.x1, o.z0, o.z1); }
      else if (id >= 1000) { const o = s.circles[id - 1000]; q = Math.hypot(x - o[0], z - o[1]) - o[2]; }
      else { const o = s.boxes[id]; q = rectDist(x, z, o[0], o[1], o[2], o[3]); }
      if (q < d) d = q;
    }
    return d;
  }
  road(x: number, z: number) { return this.roadCell[this.id(x, z)] === 1; }
  inside(x: number, z: number, m = 0) { const b = this.b; return x > b.x0 + m && x < b.x1 - m && z > b.z0 + m && z < b.z1 - m; }
  /** Yürünebilir bölgeleri etiketler; en büyük bölge dışındaki cepler hedef olamaz. */
  private label(r: number) {
    const L = new Int32Array(this.dist.length), st: number[] = []; let n = 0, best = 0, size = 0;
    for (let s = 0; s < L.length; s++) {
      if (L[s] || this.dist[s] < r) continue; n++; let c = 0; L[s] = n; st.push(s);
      while (st.length) { const q = st.pop()!, i = q % this.nx; c++; for (const m of [i > 0 ? q - 1 : -1, i < this.nx - 1 ? q + 1 : -1, q - this.nx, q + this.nx]) if (m >= 0 && m < L.length && !L[m] && this.dist[m] >= r) { L[m] = n; st.push(m); } }
      if (c > size) { size = c; best = n; }
    }
    this.regions.set(r, L); this.mainRegion.set(r, best);
  }
  /** r yarıçaplı bir gövde bu noktada durabilir ve ana bölgeye ulaşabilir mi? */
  walkable(x: number, z: number, r: number) { return this.inside(x, z) && this.clear(x, z) >= r && this.reach(this.id(x, z), r); }
  private reach(id: number, r: number) { const L = this.regions.get(r); return this.dist[id] >= r && (!L || L[id] === this.mainRegion.get(r)); }
  /** En yakın ulaşılabilir hücrenin merkezi; pavement=true ise yol hücreleri sayılmaz. */
  nearest(x: number, z: number, r: number, pavement = false, max = 40): { x: number; z: number } | null {
    const c = this.id(x, z), ci = c % this.nx, ck = (c / this.nx) | 0; let best = -1, bd = Infinity;
    for (let R = 0; R <= max && (best < 0 || (R - 1) * this.cell < bd); R++) for (let k = ck - R; k <= ck + R; k++) {
      if (k < 0 || k >= this.nz) continue; const edge = k === ck - R || k === ck + R;
      for (let i = ci - R; i <= ci + R; i += edge ? 1 : Math.max(1, 2 * R)) {
        if (i < 0 || i >= this.nx) continue; const q = k * this.nx + i; if (!this.reach(q, r) || (pavement && this.roadCell[q])) continue;
        const d = Math.hypot(this.cx(i) - x, this.cz(k) - z); if (d < bd) { bd = d; best = q; }
      }
    }
    return best < 0 ? null : { x: this.cx(best % this.nx), z: this.cz((best / this.nx) | 0) };
  }
  /** İki nokta arasında r yarıçaplı gövde düz geçebilir mi? Yola giren düz çizgi, dik değilse sayılmaz. */
  line(x0: number, z0: number, x1: number, z1: number, r: number, road = false) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.12));
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (this.clear(x, z) < r || (!road && this.road(x, z))) return false; }
    return true;
  }

  request(x0: number, z0: number, x1: number, z1: number, r: number): PathTicket {
    const t: PathTicket = { state: "wait", path: [], x0, z0, x1, z1, r, cancelled: false }; this.queue.push(t); return t;
  }
  /** Kare başına en çok `budget` hücre açar; uzun aramalar birkaç kareye yayılır. */
  tick(budget = 1400) {
    while (budget > 0) {
      if (!this.job) { const t = this.queue.shift(); if (!t) return; if (t.cancelled) continue; this.job = t; if (!this.begin(t)) { t.state = "fail"; this.job = null; continue; } }
      if (this.job.cancelled) { this.job = null; continue; }
      budget = this.expand(this.job, budget);
    }
  }
  private begin(t: PathTicket) {
    const s = this.nearest(t.x0, t.z0, t.r), g = this.nearest(t.x1, t.z1, t.r); if (!s || !g) return false;
    if (this.clear(t.x1, t.z1) < t.r) { t.x1 = g.x; t.z1 = g.z; }
    this.run++; this.heapN = 0; this.start = this.id(s.x, s.z); this.goal = this.id(g.x, g.z);
    this.g[this.start] = 0; this.from[this.start] = -1; this.stamp[this.start] = this.run; this.f[this.start] = this.h(this.start); this.push(this.start);
    return true;
  }
  private h(a: number) { const g = this.goal, dx = Math.abs(a % this.nx - g % this.nx), dz = Math.abs(((a / this.nx) | 0) - ((g / this.nx) | 0)); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); }
  private expand(t: PathTicket, budget: number) {
    const nx = this.nx, r = t.r, zb = this.src.zebra;
    while (budget-- > 0) {
      if (!this.heapN) { t.state = "fail"; this.job = null; return budget; }
      const q = this.pop(); if (this.closed[q] === this.run) continue; this.closed[q] = this.run;
      if (q === this.goal) { t.path = this.trace(t); t.state = "ok"; this.job = null; return budget; }
      const i = q % nx, k = (q / nx) | 0;
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        if (!di && !dk) continue; const I = i + di, K = k + dk; if (I < 0 || K < 0 || I >= nx || K >= this.nz) continue;
        const m = K * nx + I; if (this.dist[m] < r || this.closed[m] === this.run) continue;
        if (di && dk && (this.dist[k * nx + I] < r || this.dist[K * nx + i] < r)) continue;
        let c = di && dk ? 1.414 : 1;
        if (this.dist[m] < r + 0.22) c *= 1.35; // duvara sürtünmesin
        if (this.roadCell[m] || this.roadCell[q]) { const x = this.cx(I); c *= di ? 14 : zb && x > zb.x0 && x < zb.x1 ? 1.6 : 2.4; } // dik geçiş; yaya geçidi ucuz
        const g = this.g[q] + c;
        if (this.stamp[m] !== this.run || g < this.g[m]) { this.stamp[m] = this.run; this.g[m] = g; this.from[m] = q; this.f[m] = g + this.h(m) * 1.001; this.push(m); }
      }
    }
    return 0;
  }
  private push(v: number) { const H = this.heap; if (this.heapN >= H.length) return; let i = this.heapN++; const f = this.f[v]; while (i > 0) { const p = (i - 1) >> 1; if (this.f[H[p]] <= f) break; H[i] = H[p]; i = p; } H[i] = v; }
  private pop() {
    const H = this.heap, top = H[0], v = H[--this.heapN], n = this.heapN, f = this.f[v]; let i = 0;
    for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && this.f[H[c + 1]] < this.f[H[c]]) c++; if (this.f[H[c]] >= f) break; H[i] = H[c]; i = c; }
    H[i] = v; return top;
  }
  private trace(t: PathTicket): Waypoint[] {
    const cells: number[] = []; for (let q = this.goal; q >= 0; q = this.from[q]) cells.push(q); cells.reverse();
    const P = cells.map((q) => ({ x: this.cx(q % this.nx), z: this.cz((q / this.nx) | 0), road: this.roadCell[q] === 1 }));
    const last = P.length - 1; if (!P[last].road || this.road(t.x1, t.z1)) { P[last].x = t.x1; P[last].z = t.z1; }
    P[0].x = t.x0; P[0].z = t.z0;
    const out: Waypoint[] = []; let i = 0;
    while (i < last) {
      if (P[i + 1].road || P[i].road || (i + 2 <= last && P[i + 2].road)) { // yol parçası: giriş ve çıkış kaldırım noktaları korunur
        let j = i + 1; if (!P[j].road && j < last && !P[i].road) j++; while (j < last && P[j].road) j++; if (j < last && !P[j + 1].road) j++;
        const entry = !P[i].road; if (out.length && entry) out[out.length - 1].kerb = true; else if (entry) out.push({ x: P[i].x, z: P[i].z, kerb: true });
        out.push({ x: P[j].x, z: P[j].z, kerb: false }); i = j;
      } else { // görünen en uzak kaldırım noktasına ip ger
        let end = i + 1; while (end < last && !P[end + 1].road) end++; if (end < last && end - 1 > i) end--; // beklerken kaldırımın içinde kal
        // uzaktan yakına değil, artan adımla ileri bak: uzun yollarda tek karelik takılma olmaz
        let j = i + 1, step = 16; while (step >= 1) { const q = Math.min(end, j + step); if (q > j && this.line(P[i].x, P[i].z, P[q].x, P[q].z, t.r)) j = q; else step >>= 1; if (j === end) break; }
        out.push({ x: P[j].x, z: P[j].z, kerb: false }); i = j;
      }
    }
    if (!out.length) out.push({ x: t.x1, z: t.z1, kerb: false });
    return out;
  }
}
function rectDist(x: number, z: number, x0: number, x1: number, z0: number, z1: number) {
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}
