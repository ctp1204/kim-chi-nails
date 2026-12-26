// Đường đi vào tiệm: các khung hình đã render sẵn (thư mục f/) kèm bản đồ độ sâu.
// WebGL dùng độ sâu để dựng góc nhìn ở giữa hai khung, nên chuyển động liền mạch dù cuộn chậm.
// Nếu trình duyệt không cho đọc tệp hình bằng fetch hoặc không có WebGL thì chỉ vẽ khung gần nhất (FLAT).
(async () => {
const VER = (document.currentScript?.src.match(/\?.*/) || [''])[0];   // số phiên bản lấy từ thẻ script trong index.html, để trình duyệt không trộn ảnh cũ với ảnh mới
const canvas = document.getElementById('scene'), root = document.documentElement, tv = document.getElementById('tv'), desk = document.createElement('div');
desk.id = 'desk'; desk.append(tv); canvas.after(desk);   // màn hình MacBook: hình nền, bên trong là khung video nhạc dời từ thẻ chữ sang
const lost = () => { root.classList.add('nogl'); dispatchEvent(new Event('scenelost')); };
const SETS = {
  l: {w: 1280, h: 720, seg: [14, 30, 20, 20, 16], cols: 10, cw: 480, ch: 270},   // màn hình ngang
  p: {w: 480, h: 960, seg: [12, 22, 15, 15, 12], cols: 16, cw: 160, ch: 320},    // điện thoại dọc
};
const INV = 1 / .35;                                   // nghịch đảo độ sâu lớn nhất trong bản đồ
const FOCUS = [.64, .5, .5, .42, .6, .66];             // điểm giữ lại khi ảnh ngang bị cắt hai bên
const NAILS = /*BOX*/{l: [0.43372, 0.88628, 0.1762, 0.45762], p: [0.09397, 0.90602, 0.23162, 0.39242]}/*END*/;
const STOPS = [0, 1, 2, 3, 4, 4.75, 5];                // chỗ dừng trên đường đi ứng với từng mục .step trong index.html: mục nhạc xuân dừng trước MacBook
const calm = matchMedia('(prefers-reduced-motion: reduce)'), steps = [...document.querySelectorAll('.step')];
const ease = v => v * v * (3 - 2 * v), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, v) => ease(clamp((v - a) / (b - a), 0, 1));

// ---------- Máy quay: trùng với cảnh gốc (nguon-3d/scene.py) ----------
const K = [[[-1.7,1.62,11.4],[-.1,2.75,0],.15,.07],[[-.25,1.6,5],[0,1.85,0],0,0],[[0,1.58,.3],[0,1.45,-7],0,0],[[1.25,1.62,-2.5],[-3.1,1.02,-6],-.1,.1],[[-1.5,1.62,-4.3],[3.2,.92,-7.3],.12,.1],[[0,1.4,-8.98],[0,1.17,-10],.16,.15]];
const spline = (j, u) => { u = clamp(u, 0, 5 - 1e-6); const i = u | 0, t = u - i, p = [-1, 0, 1, 2].map(d => K[clamp(i + d, 0, 5)][j]); return [0, 1, 2].map(k => .5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3)); };
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const camera = (u, tall, asp) => {
  const p = spline(0, u), q = spline(1, u), i = Math.min(4, u | 0), f = sm(0, 1, u - i), a = K[i], b = K[i + 1];
  if (tall) { if (u < 1) p[2] += (1 - u) * 1.2; p[2] += sm(4, 5, u) * .42; }
  const d = norm(q.map((v, k) => v - p[k])), r = norm(cross(d, [0, 1, 0])), up = cross(r, d);
  return {p, m: [...r, ...up, -d[0], -d[1], -d[2]], k: [.5 / Math.tan((tall ? 66 : 46) * Math.PI / 360), tall ? 0 : -(a[2] + (b[2] - a[2]) * f) * asp, tall ? -(a[3] + (b[3] - a[3]) * f) : -.1 * sm(4.75, 5, u)]};   // .1: tới bảng màu thì hình ngang nâng lên, để thấy trọn logo trước quầy
};

// ---------- WebGL ----------
const canFetch = await fetch('f/l-sau.webp' + VER).then(r => r.ok, () => false);
const probe = document.createElement('canvas').getContext('webgl'), big = probe && probe.getParameter(probe.MAX_TEXTURE_SIZE) >= 4800; probe?.getExtension('WEBGL_lose_context')?.loseContext();
const g = canFetch && big && canvas.getContext('webgl', {antialias: false, powerPreference: 'high-performance'});
const FLAT = !g, c2 = FLAT && canvas.getContext('2d');
let U = {}, texture = im => im;
const initGL = () => {
const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a.x*2.-1.,1.-a.y*2.,0.,1.);}';
const FS = `precision highp float;varying vec2 v;
uniform vec4 crop;uniform float asp,mixT,inv,tintA,tintF;uniform vec4 box;uniform vec2 rows;
uniform sampler2D A,B,D,N;uniform vec4 cellA,cellB;uniform vec2 half_;
uniform mat3 mC,mA,mB;uniform vec3 pC,pA,pB,kC,kA,kB;
float idep(vec4 c,vec2 u){return texture2D(D,c.xy+clamp(u,half_,1.-half_)*c.zw).r*inv;}
// tìm điểm ảnh trong khung S ứng với điểm uv của góc nhìn hiện tại
vec3 seek(vec2 uv,vec4 c,mat3 mS,vec3 pS,vec3 kS){
  float e=1.;vec2 s=uv;
  for(int i=0;i<5;i++){
    float id=max(idep(c,s),.0026);
    vec3 rs=vec3((s.x-.5)*asp+kS.y,.5-s.y+kS.z,-kS.x)/kS.x;
    vec3 P=pS+mS*rs/id-pC;vec3 q=P*mC;float z=max(-q.z,.02);
    vec2 o=vec2((q.x/z*kC.x-kC.y)/asp+.5,.5-q.y/z*kC.x+kC.z);vec2 r=uv-o;e=length(r*vec2(asp,1.));s+=r*(i<3?1.:.6);
  }
  return vec3(s,e);
}
vec3 paint(vec2 s){vec3 c=texture2D(B,s).rgb;vec2 t=(s-box.xz)/(box.yw-box.xz);
  if(tintA>0.&&t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){t.y=clamp(t.y,.01,.99);vec3 n=mix(texture2D(N,vec2(t.x,(rows.x+t.y)/8.)).rgb,texture2D(N,vec2(t.x,(rows.y+t.y)/8.)).rgb,tintF);
    float f=min(min(t.x,1.-t.x)*30.,min(t.y,1.-t.y)*16.);c=mix(c,n,tintA*clamp(f,0.,1.));}return c;}
void main(){vec2 uv=crop.xy+v*crop.zw;
  vec3 a=seek(uv,cellA,mA,pA,kA),b=seek(uv,cellB,mB,pB,kB);
  vec2 ia=step(vec2(0.),a.xy)*step(a.xy,vec2(1.)),ib=step(vec2(0.),b.xy)*step(b.xy,vec2(1.));
  float wa=(1.-mixT)*(ia.x*ia.y*exp(-a.z*a.z*20000.)+.002),wb=mixT*(ib.x*ib.y*exp(-b.z*b.z*20000.)+.002);
  gl_FragColor=vec4((texture2D(A,a.xy).rgb*wa+paint(b.xy)*wb)/max(wa+wb,1e-6),1.);}`;
const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o)); return o; };
const P = g.createProgram(); g.attachShader(P, sh(g.VERTEX_SHADER, VS)); g.attachShader(P, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(P);
g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.bindAttribLocation(P, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(P, 'a'), 2, g.FLOAT, false, 0, 0);
for (let i = 0; i < g.getProgramParameter(P, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(P, i).name; U[n] = g.getUniformLocation(P, n); }
['A', 'B', 'D', 'N'].forEach((n, i) => g.uniform1i(U[n], i)); g.uniform1f(U.inv, INV);
texture = (im, f = g.RGB) => { const t = g.createTexture(); g.activeTexture(g.TEXTURE7); g.bindTexture(g.TEXTURE_2D, t); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); g.texImage2D(g.TEXTURE_2D, 0, f, f, g.UNSIGNED_BYTE, im); return t; };
};
if (g) initGL();

// ---------- Tải hình ----------
let set, W = 1, H = 1, marks = [], cur = -1, goal = 0, raf = 0, last = 0, color = window.pickedColor || 0, prev = 0, fade = 1, broken = 0, dir = 1;
const REACH = 9;   // số khung giữ sẵn trong bộ nhớ đồ họa ở mỗi phía
// Hình được tải thành blob rồi giải mã ở luồng nền
const viaImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const picture = (src, done) => { const o = {}; (FLAT ? viaImage(src) : fetch(src).then(r => r.ok ? r.blob() : Promise.reject())).then(d => { o.data = d; o.ok = true; }, () => { if (++broken > 12 && !set.img.some(x => x?.ok)) lost(); }).then(() => { done?.(o); wake(); }); return o; };
const bitmap = o => FLAT ? Promise.resolve(o.data) : createImageBitmap(o.data);
const single = (s, key, src) => picture(src, o => o.ok && bitmap(o).then(b => { s[key] = texture(b, g && key === 'depth' ? g.LUMINANCE : g?.RGB); b.close?.(); wake(); }));
const open = k => {
  const s = SETS[k]; if (s.img) return s;
  s.key = k; s.tall = k === 'p'; s.asp = s.w / s.h; s.n = s.seg.reduce((a, b) => a + b, 0) + 1; s.img = Array(s.n); s.tex = new Map(); s.busy = new Set(); s.ready = [];
  s.u = []; s.seg.forEach((c, i) => { for (let j = 0; j < c; j++) s.u.push(i + j / c); }); s.u.push(5); s.cam = s.u.map(u => camera(u, s.tall, s.asp)); s.rowsN = Math.ceil(s.n / s.cols);
  // Tải thưa trước rồi dày dần: chỉ cần vài khung là đã cuộn được cả đường đi
  const order = [0]; let b = 0; for (const c of s.seg) order.push(b += c);
  for (const st of [6, 3, 1]) for (let i = 0; i < s.n; i += st) order.push(i);
  const q = [...new Set(order)]; let at = 0;
  const next = () => { if (at < q.length) { const i = q[at++]; s.img[i] = picture(`f/${k}${String(i).padStart(3, '0')}.webp${VER}`, next); } };
  single(s, 'depth', `f/${k}-sau.webp${VER}`);
  for (let i = 0; i < 6; i++) next();
  single(s, 'tint', `f/${k}-mau.webp${VER}`);
  return s;
};
// Giải mã ở luồng nền, mỗi nhịp vẽ chỉ đưa một khung vào bộ nhớ đồ họa
const feed = (f, st) => {   // st: bước nhảy giữa các khung cần nạp, lớn hơn 1 khi đang lướt nhanh
  const s = set;
  if (s.ready.length) { s.ready.sort((a, b) => Math.abs(a.i - f) - Math.abs(b.i - f)); const {i, b} = s.ready.shift(); if (!s.tex.has(i)) s.tex.set(i, texture(b)); b.close?.(); s.busy.delete(i); }
  for (const [i, t] of s.tex) if (s.tex.size > REACH * 2 + 4 && Math.abs(i - f) > REACH * st + 2) { g && g.deleteTexture(t); s.tex.delete(i); }
  const c = Math.round(f / st) * st;
  for (let d = 0; d <= REACH && s.busy.size < 5; d++) for (const i of st > 1 ? [c + d * st * dir] : dir > 0 ? [c + d, c - d] : [c - d, c + d]) if (s.img[i]?.ok && !s.tex.has(i) && !s.busy.has(i)) { s.busy.add(i); bitmap(s.img[i]).then(b => { s.ready.push({i, b}); wake(); }, () => s.busy.delete(i)); }
  return s.ready.length > 0;
};
const index = u => { const i = Math.min(4, u | 0); let b = 0; for (let k = 0; k < i; k++) b += set.seg[k]; return b + (u - i) * set.seg[i]; };
const at = i => i === 5 && innerWidth > 760 && innerWidth <= 1100 ? .5 : FOCUS[i];   // màn vừa: đẩy bảng móng sang phải, tránh khung chữ

// ---------- Lớp sống động trên cảnh: khói hương, đèn nháy và video trên màn hình MacBook ----------
// Toạ độ trong cảnh gốc -> điểm ảnh trên canvas. c: máy quay của hình đang vẽ, x y w h: chỗ đặt hình trên màn
const placer = (s, c, x, y, w, h) => P => { const d = P.map((v, k) => v - c.p[k]), q = [0, 1, 2].map(k => d[0] * c.m[k * 3] + d[1] * c.m[k * 3 + 1] + d[2] * c.m[k * 3 + 2]), z = -q[2]; return [x + ((q[0] / z * c.k[0] - c.k[1]) / s.asp + .5) * w, y + (.5 - q[1] / z * c.k[0] + c.k[2]) * h, z]; };
const shown = (seen, f) => { const i = f | 0, a = +seen[i] || 0, b = +(seen[i + 1] ?? seen[i]) || 0; return (a + (b - a) * (f - i)) / 9; };   // seen: từng khung thấy rõ tới đâu, 0 đến 9

// Khói: lớp vẽ nhỏ bám theo đầu ba nén hương ở bàn thờ Ông Địa
const ALTAR = {tips: [[-3.346, 0.859, -11.168], [-3.318, 0.879, -11.164], [-3.294, 0.855, -11.18]], fires: [[-3.476, 0.638, -11.15], [-3.168, 0.638, -11.215], [-3.831, 0.574, -11.085], [-2.817, 0.574, -11.301]], glints: [[-3.394, 1.615, -11.522], [-4.024, 1.291, -11.082], [-2.639, 1.291, -11.376], [-3.861, 0.993, -11.229], [-3.3, 0.57, -11.174]]};   // toạ độ trong cảnh gốc
const SEEN = {l: '00000258999999000009999990006099999999999999999999999999999999999999999999990000000000000000000000000', p: '00000269999900009999005199999999999999999999990000009999000000000000000000000'};   // từng khung thấy làn khói rõ tới đâu, 0 đến 9: cửa, cây, người có thể che
const PM = 500, TALL = 450, WIDE = 360, FW = 520, FH = 620, FX = 260, FY = 480;   // số điểm vẽ cho một mét, độ cao và độ xoè của khói, khổ lớp vẽ, chỗ đặt đầu nén hương giữa
const fog = document.createElement('canvas'), ink = fog.getContext('2d'); fog.width = FW; fog.height = FH;
fog.style.cssText = `position:absolute;left:0;top:0;width:${FW}px;height:${FH}px;transform-origin:0 0;pointer-events:none;visibility:hidden`; canvas.after(fog);
let spots = null, liveRaf = 0, liveLast = 0, fine = 1;
const wisp = (v, t, p, q) => {   // độ lệch ngang của một sợi khói ở độ cao v (0 đến 1)
  const a = Math.max(0, v - .06) ** 1.3 * .15;
  return a * (.8 * Math.sin(v * 5 - t * .9 + p * 2.3) + .6 * Math.sin(v * 10.5 - t * 2 + p) + .22 * Math.sin(v * 21 - t * 3.6 + p * 1.7 + q)) + .05 * v * v * Math.sin(t * .23)
    + q * (.0025 + .085 * v ** 1.25 * (.6 + .4 * Math.sin(v * 9 - t * 1.6 + p))) + .034 * v * Math.sin(q * 2.6 + v * 12 - t * 2.3 + p) + (p - 1.3) * .07 * v;
};
const flare = (x, y, r, rgb, a) => { const k = ink.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(${rgb},${a})`); k.addColorStop(.35, `rgba(${rgb},${a * .35})`); k.addColorStop(1, `rgba(${rgb},0)`); ink.fillStyle = k; ink.fillRect(x - r, y - r, r * 2, r * 2); };
const haze = document.createElement('canvas'); haze.width = haze.height = 64;
{ const h = haze.getContext('2d'), k = h.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, .5], [.4, .26], [.75, .06], [1, 0]].forEach(([v, a]) => k.addColorStop(v, `rgba(232,228,236,${a})`)); h.fillStyle = k; h.fillRect(0, 0, 64, 64); }
const puff = t => {
  const {tips, fires, glints} = spots, N = 44, Q = 15, rw = Math.ceil(FW * fine); if (fog.width !== rw) { fog.width = rw; fog.height = Math.ceil(FH * fine); } ink.setTransform(fine, 0, 0, fine, 0, 0); ink.clearRect(0, 0, FW, FH); ink.globalCompositeOperation = 'lighter';
  fires.forEach(([x, y], i) => flare(x, y, i < 2 ? 34 : 46, i < 2 ? '255,176,84' : '255,140,150', (i < 2 ? .5 : .3) * (.72 + .18 * Math.sin(t * 7.3 + i * 2) + .1 * Math.sin(t * 13.7 + i * 5))));
  glints.forEach(([x, y], i) => { const a = Math.max(0, Math.sin(t * .8 + i * 2.1)) ** 18; if (a < .02) return; const r = 26 * a; flare(x, y, r, '255,236,190', .9 * a); ink.fillStyle = `rgba(255,244,214,${.8 * a})`; ink.beginPath(); for (let k = 0; k < 8; k++) { const b = k * Math.PI / 4, l = k % 2 ? 1.6 : r; ink.lineTo(x + l * Math.cos(b), y + l * Math.sin(b)); } ink.fill(); });
  // Mỗi làn khói là nhiều sợi mảnh chồng lên nhau, chỗ chụm thì đậm, chỗ toả thì nhạt, kèm các cụm mờ bay lên cho có độ dày
  tips.forEach(([x, y], n) => {
    const k = ink.createLinearGradient(0, y, 0, y - TALL); [[0, .15], [.05, .5], [.2, .55], [.45, .6], [.7, .5], [.88, .22], [1, 0]].forEach(([v, a]) => k.addColorStop(v, `rgba(236,232,238,${a})`)); ink.strokeStyle = k; ink.lineJoin = 'round';
    for (let j = 0; j < Q; j++) { ink.lineWidth = j % 3 ? 14 : 7; ink.globalAlpha = j % 3 ? .042 : .06; ink.beginPath(); for (let i = 0; i <= N; i++) ink.lineTo(x + WIDE * wisp(i / N, t, n * 1.3, j / (Q - 1) * 2 - 1), y - i / N * TALL); ink.stroke(); }
    for (let i = 0; i < 16; i++) { const v = (t * .17 + i / 16 + n * .021) % 1, r = 9 + 62 * v; ink.globalAlpha = .44 * Math.min(1, v * 5) * (1 - v) ** .9; ink.drawImage(haze, x + WIDE * wisp(v, t, n * 1.3, Math.sin(i * 2.4) * .6) - r, y - v * TALL - r, r * 2, r * 2); }
  });
  ink.globalAlpha = 1;
  tips.forEach(([x, y], i) => { const a = .75 + .25 * Math.sin(t * 2.6 + i * 1.9); flare(x, y, 13, '255,96,28', .85 * a); });
};
const fogOff = () => { spots = null; fog.style.visibility = 'hidden'; };
const fogAt = (s, c, f, to, h) => {
  const o = shown(SEEN[s.key], f); if (o < .05) return fogOff();
  const [ox, oy, z] = to(ALTAR.tips[1]); if (z < .3) return fogOff();
  const px = canvas.clientWidth / W, k = c.k[0] * h / z / PM, near = P => { const [u, v] = to(P); return [FX + (u - ox) / k, FY + (v - oy) / k]; };
  spots = {tips: ALTAR.tips.map(near), fires: ALTAR.fires.map(near), glints: ALTAR.glints.map(near)};
  fine = clamp(Math.ceil(k * px * Math.min(2, devicePixelRatio || 1) * 10) / 10, .2, 1);   // vẽ đúng cỡ đang hiện: thu nhỏ từ lớp to sẽ làm khói gắt như tia sáng
  fog.style.transform = `translate(${(ox - FX * k) * px}px,${(oy - FY * k) * px}px) scale(${k * px})`; fog.style.opacity = o; fog.style.visibility = 'visible';
};

// Đèn nháy trên cây mai. at: chỗ của từng bóng, mỗi bóng ba byte x y z, bước 5 mm. l, p: từng khung, mỗi bóng một bit thấy hay bị che
const LAMPS = /*DEN*/{at: '2x9jyRhRYTMhTi4oCzJiZDXzdS/s0yTQ5C+w7zuE+C1TUEEJHEpBHDNiLlG+azrbg0L43irC4Tyg50BumVERZ0kLVkcZO1MdHkFYIkxxLFiWNlSuTE3Cg0bNkV3IqWzZ1WGt6FWF1ndmv2NBqmEfkmIWa14RUGcbMV4uJF1uMnB8Q129UILKhG7Ml3LL0W621W+Y3YtsxH9kvmksm3UXcHUPXn0fPn1AQ3pPNYVrPI2QPZugV4K4W5PLlJK9nYm0uoeZrICUxJForJRMooxNWno6QZ8/PKJfPKNuNayRSpu9VZG9a5m8l5iwrZuqp5GgwrN0satnqaFSkq1VWK5QSJ9NPbtdP71vQ7SPU7SrZb2+lcK/l7ixjLWpsL+FrrVzqsV2isFLZNlONstiS7xjRMqATc+SU9Okas6zhNOjktaYqNOKpcONlNBbY9leW81iXd5tU9x/XOmXXOGnZNOkieiig8+UmuWGi92KkeF2', l: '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', p: 'Dw+A/6D/5Hfg/+H/F/g9gA8PgP+g/+R34P/h/xf4PYAPD4D/oP/kd+D+4f8X+D0ADgeA/yD/JHfg/uH/F/g9AA4HgP8A/iR34P7h/xf4PQAOJ4D/AP4kd+D+4f8X+D0ADqfg/0D+BHdA/mH/F/g9AA+X4P7g/8B3APwh/Bf4PQAPh2D84P3gdKD4geAXwDQACYZg++D78Hfg9uHbFzgxAA+F4OfgR/QD4A7gPwD4BQAHg+A/4L/w9+D+4f8X+jUAD4fg/+D/8Pfg/uH/F/g1AA+H4f/g//D34P7h/xf4NQAPh+H/4P/w9+D+4f8X+DUAD8fh/+D/8Pfg/uH/F/g1AA/H4f/g//D34P7h/xf4NQAPx+H/4P/w9+D+4f8X+DUAj8fh/+D/8Pfg/uH/F/g1AI/H4f/g//D34P7h/xf4NQCPx+H/4P/w9+D+4f8X+DUAj8fh/+D/8Pfg/uH/F/g1AI/H4f/g//D34P7h/xf4NQCPx+H/4P/w9+D+4f8X+DUAj8fh/+D/8Pfg/uH/F/g1AI/H4f/g//D34P7h/xf4NQCPx+H/4P/w9+D+4f8X+DUAj8fg/+D/8Pfg/uH/F/g1AI/H4P/g//D34P7h/xf4NQCPx+D/4f/w9+D+4f8X+DUAj8fg/+H/8Pfg/uH/F/g1AI/H4P/h//D34P7h/xf4NQCPx+H/4f/w9+D+4f8X+DUAj8fh/+H/8Pfg/uH/F/g1AI/H4f/g//D34P7h/xf4NQCPx+H/4f/w9+H+4fsX+D0Aj8fh/+H/8Pfg/uH7F/h9QI/n4P/h//D34X7h+xf4d0CP5+Cf8P/y9+D+4fsX+HdAj+fgn/D/8Hfg/uH7F/h3wA+H4D+wf/B34P7h+xf4d8AOB4A/AP4FdwL8AfgX4DWADAcAOAB4ADQA8AHgFwAwAAgCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAYAcABwAAAAQAAAAAAAAA4PAH4A/gH3APwB+BfgdkAPz2H/4P/U9+D+4f8X+DUAD8/w/+D/0Pfg/sH/F/g9gAfD8B/gH9A/wb/h/wfwPYAHwfAH4AfAA8AGwB4AcAWAAeDwA+ADwAPAAoAAAAAAAAGg4AHAAcAAgAAAAAAAAAABgOABwAHAAAAAAAAAAAAAA8DgA4ADwACAAgAAAAAAAAfB4AeAB4ACgAYAGAAAAAAHweAHgAeABgAPAD4AWAQABYHgDwAfAA4ALgB+Adg8gAWD4C2AH8A+gG4A/AebbIA1g+B9EH2avwPuC/w3g+WAOD4B+BH4BjgL7g/sN4P8ADAcAcAB4ArAB4APADgDgAAQEAEAAYAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='}/*END*/, HUES = ['255,52,40', '255,170,30', '40,210,90', '255,70,170', '50,130,255'];
const code = v => Uint8Array.from(atob(v), ch => ch.charCodeAt(0)), sight = {l: code(LAMPS.l), p: code(LAMPS.p)};
const grid = code(LAMPS.at), bulbs = Array.from({length: grid.length / 3}, (_, i) => [-.49, .6, -7.39].map((o, k) => o + grid[i * 3 + k] * .005)), ROW = Math.ceil(bulbs.length / 8);
const lamp = document.createElement('canvas'), glow = lamp.getContext('2d'); lamp.style.cssText = 'position:absolute;inset:0;pointer-events:none;visibility:hidden'; fog.after(lamp);
const beads = HUES.map(rgb => {   // mỗi màu hai hình vẽ sẵn: quầng sáng và ruột bóng
  const pic = stops => { const m = document.createElement('canvas'), q = m.getContext('2d'), k = q.createRadialGradient(32, 32, 0, 32, 32, 32); m.width = m.height = 64; stops.forEach(([v, col]) => k.addColorStop(v, col)); q.fillStyle = k; q.fillRect(0, 0, 64, 64); return m; };
  return [pic([[0, `rgba(${rgb},.95)`], [.22, `rgba(${rgb},.7)`], [.5, `rgba(${rgb},.22)`], [1, `rgba(${rgb},0)`]]), pic([[0, '#fff'], [.4, '#fff'], [.72, `rgb(${rgb})`], [.86, `rgb(${rgb})`], [1, `rgba(${rgb},0)`]])];
});
let lit = [], swept = null;
const wave = v => sm(.25, .8, .5 + .5 * Math.sin(v));
const MODES = [(t, i) => wave(t * 3.4 - i * .5), (t, i) => wave(t * 2.6 + i % 5 * 2.51), (t, i) => wave(t * (1.8 + i * 7 % 5 * .45) + i * 2.4)];   // chạy dọc dây, đổi theo màu, lấp lánh từng bóng
const blink = t => {   // t: giây; null thì sáng đều, không nháy
  if (swept) glow.clearRect(...swept); swept = null; if (!lit.length) return;
  const n = t === null ? 0 : t / 7 % 3, m = n | 0, mix = sm(.85, 1, n - m); let l = 1e9, r = -1e9, u = 1e9, d = -1e9;
  for (const [x, y, size, i, o] of lit) {
    const a = t === null ? .85 : MODES[m](t, i) * (1 - mix) + MODES[(m + 1) % 3](t, i) * mix, [halo, core] = beads[i % 5], R = size * (.6 + .4 * a), q = Math.max(1.1, size * .2);
    glow.globalAlpha = o * (.1 + .9 * a); glow.drawImage(halo, x - R, y - R, R * 2, R * 2); glow.globalAlpha = o * (.35 + .65 * a); glow.drawImage(core, x - q, y - q, q * 2, q * 2);
    l = Math.min(l, x - size); r = Math.max(r, x + size); u = Math.min(u, y - size); d = Math.max(d, y + size);
  }
  glow.globalAlpha = 1; swept = [l - 2, u - 2, r - l + 4, d - u + 4];
};
const lampAt = (s, c, f, to, h) => {   // m1: một mét dài bao nhiêu điểm ảnh. Ở xa thì vẽ bóng to hơn thật một chút cho dễ thấy
  const v = sight[s.key], a = (f | 0) * ROW, b = Math.min(f + 1 | 0, s.n - 1) * ROW, m = f % 1, bit = (at, i) => v[at + (i >> 3)] >> 7 - (i & 7) & 1; lit = [];
  bulbs.forEach((P, i) => { const o = bit(a, i) * (1 - m) + bit(b, i) * m; if (o < .02) return; const [x, y, z] = to(P), m1 = c.k[0] * h / z, size = m1 * .05 + Math.min(m1 * .03, 4 * W / canvas.clientWidth); if (x > -size && x < W + size && y > -size && y < H + size) lit.push([x, y, size, i, o]); });
  if (lamp.width !== W || lamp.height !== H) { lamp.width = W; lamp.height = H; swept = null; }
  lamp.style.visibility = lit.length ? 'visible' : 'hidden'; blink(calm.matches ? null : performance.now() / 1000);
};

// MacBook ở quầy có sẵn trong hình. Tới gần thì #desk được dán đúng lên màn hình: hình nền cho nét, bật nhạc thì khung video YouTube (#tv, page.js lo phần phát) mở ra trên đó
const SCREEN = [[0.7, 1.753, -10.571], [1.525, 1.753, -10.335], [1.503, 1.201, -10.26], [0.679, 1.201, -10.496]];   // bốn góc màn hình: trên trái, trên phải, dưới phải, dưới trái
const SIGN = [[-.35, .93, -9.87], [.35, .93, -9.87], [-.35, .689, -9.87], [.35, .689, -9.87]];                          // bốn góc logo ở mặt trước quầy
const CLEAR = {l: 87, p: 70};                          // từ khung này trở đi không còn gì che màn hình
let nook = {k: 1, x: 0, y: 0, low: 0};                 // chỗ đặt hình khi dừng trước MacBook: phóng to mấy lần, lệch bao nhiêu, mép dưới màn hình của MacBook
const pin = (w, h, [[a, b], [c, d], [e, f], [g, i]]) => {   // ma trận CSS dán hình chữ nhật w x h vào bốn điểm
  const x1 = c - e, x2 = g - e, x3 = a - c + e - g, y1 = d - f, y2 = i - f, y3 = b - d + f - i, D = x1 * y2 - x2 * y1, p = (x3 * y2 - x2 * y3) / D, q = (x1 * y3 - x3 * y1) / D;
  return `matrix3d(${[(c - a + p * c) / w, (d - b + p * d) / w, 0, p / w, (g - a + q * g) / h, (i - b + q * i) / h, 0, q / h, 0, 0, 1, 0, a, b, 0, 1]})`;
};
const tvAt = (s, f, to) => {
  const o = clamp(f - CLEAR[s.key] + 1, 0, 1), px = canvas.clientWidth / W; desk.style.visibility = o ? 'visible' : 'hidden';
  if (f > CLEAR[s.key] - 15 && !desk.style.backgroundImage) desk.style.backgroundImage = `url(f/man.webp${VER})`;
  if (o) { desk.style.opacity = o; desk.style.transform = pin(480, 312, SCREEN.map(P => to(P).slice(0, 2).map(v => v * px))); }
};
desk.addEventListener('click', e => { if (e.target === desk && !tv.classList.contains('on')) tv.click(); });   // chạm vào thanh menu hay hàng biểu tượng cũng mở nhạc
// Trước MacBook thì tiến sát hơn cho dễ xem: YouTube yêu cầu khung phát cao từ 200 điểm ảnh trở lên, khung phát chiếm .865 chiều cao màn hình
const nookAt = (s, d) => {
  const z = Math.max(W / s.w, H / s.h), w = s.w * z, h = s.h * z, to = placer(s, camera(4.75, s.tall, s.asp), 0, 0, w, h), q = SCREEN.map(to), n = SIGN.map(to), X = q.map(v => v[0]), Y = q.map(v => v[1]), top = (s.tall ? 78 : 84) * d;   // 78, 84: ngay dưới thanh menu
  const l = Math.min(...X), r = Math.max(...X), t = Math.min(...Y), b = Math.max(...Y), rim = t - (b - t) * .02, fit = s.tall ? 9 : (H - top - 10 * d) / (Math.max(...n.map(v => v[1])) - rim);   // rim: mép trên của máy. fit: phóng tới mức này thì logo vẫn nằm trọn trong màn hình
  const k = Math.min(Math.max(1, 245 * d / (b - t), Math.min(1.25, fit)), .94 * W / (r - l)), side = s.tall ? 0 : 12 * d - k * Math.min(...n.map(v => v[0]));
  const x = clamp(Math.max(W * (s.tall ? .5 : .6) - k * (l + r) / 2, s.tall ? -1e9 : side), W - k * w, 0), y = clamp(top - k * rim, H - k * h, 0);
  return {k, x, y, low: (y + k * b + k * (b - t) * .06) / d};
};

const liveTick = now => { liveRaf = 0; if (!(spots || lit.length) || scrollY > marks[marks.length - 1] + innerHeight * 1.1) return; if (now - liveLast > 30) { liveLast = now; if (spots) puff(now / 1000); if (lit.length) blink(now / 1000); } liveRaf = requestAnimationFrame(liveTick); };
const alive = (s, c, f, x, y, w, h) => {
  const to = placer(s, c, x, y, w, h); fogAt(s, c, f, to, h); lampAt(s, c, f, to, h); tvAt(s, f, to);
  if (calm.matches) { if (spots) puff(3); } else if ((spots || lit.length) && !liveRaf) liveRaf = requestAnimationFrame(liveTick);
};

const draw = () => {
  const s = set, f = index(cur), fast = Math.abs(index(goal) - f) > 3, more = feed(f, fast ? 2 : 1); if (!s.tex.size || !(FLAT || s.depth)) return more;
  let a = -1, b = -1; for (const i of s.tex.keys()) { if (i <= f && i > a) a = i; if (i >= f && (b < 0 || i < b)) b = i; }
  if (a < 0) a = b; if (b < 0) b = a;
  let c = camera(cur, s.tall, s.asp);
  // Chỉ dựng góc nhìn ở giữa khi có đủ hai khung liền nhau. Thiếu thì vẽ nguyên khung gần nhất: kéo giãn từ khung ở xa sẽ làm rách người và cây
  if (b - a > 1 || Math.abs(f - a) > 1) { a = b = Math.abs(f - a) < Math.abs(b - f) ? a : b; c = s.cam[a]; }
  const t = a === b ? 1 : clamp((cur - s.u[a]) / (s.u[b] - s.u[a]), 0, 1);
  const z = Math.max(W / s.w, H / s.h), i = Math.min(4, cur | 0), e = ease(cur < 4 ? 0 : cur < 4.75 ? (cur - 4) / .75 : (5 - cur) * 4), k = 1 + (nook.k - 1) * e, w = s.w * z * k, h = s.h * z * k;   // e: đang ở gần chỗ dừng trước MacBook tới đâu
  const fx = s.tall ? .5 : at(i) + (at(i + 1) - at(i)) * ease(cur - i), x0 = clamp(W / 2 - fx * s.w * z, W - s.w * z, 0), y0 = (H - s.h * z) / 2, x = x0 + (nook.x - x0) * e;
  const last = cur < 4.75 ? 0 : 1 - e, d = W / canvas.clientWidth, sh = s.h * z, low = clamp(Math.max(76 * d - .2185 * sh, Math.min(72 * d - .145 * sh, H - .975 * sh)), H - sh, y0);   // màn hình thấp: tới bảng màu thì lấy phần dưới của hình cho thấy logo, nhưng không để thanh menu che móng
  const y = y0 + (nook.y - y0) * e + (low - y0) * last;
  const j = f - a < b - f ? a : b; alive(s, FLAT ? s.cam[j] : c, f, x, y, w, h);
  if (FLAT) {
    c2.drawImage(s.tex.get(j), x, y, w, h);
    const al = clamp(1 - (5 - cur) * 25, 0, 1), m = s.tint;
    if (m && al) { const [x0, x1, y0, y1] = NAILS[s.key], mh = m.naturalHeight / 8; c2.globalAlpha = al; c2.drawImage(m, 0, color * mh, m.naturalWidth, mh, x + x0 * w, y + y0 * h, (x1 - x0) * w, (y1 - y0) * h); c2.globalAlpha = 1; }
    return more;
  }
  const cell = j => [(j % s.cols) / s.cols, (j / s.cols | 0) / s.rowsN, 1 / s.cols, 1 / s.rowsN];
  g.viewport(0, 0, W, H);
  [s.tex.get(a), s.tex.get(b), s.depth, s.tint || s.depth].forEach((q, j) => { g.activeTexture(g.TEXTURE0 + j); g.bindTexture(g.TEXTURE_2D, q); });
  g.uniform4f(U.crop, -x / w, -y / h, W / w, H / h); g.uniform1f(U.asp, s.asp); g.uniform1f(U.mixT, t); g.uniform2f(U.half_, .5 / s.cw, .5 / s.ch);
  g.uniform4fv(U.cellA, cell(a)); g.uniform4fv(U.cellB, cell(b));
  for (const [n, q] of [['C', c], ['A', s.cam[a]], ['B', s.cam[b]]]) { g.uniformMatrix3fv(U['m' + n], false, q.m); g.uniform3fv(U['p' + n], q.p); g.uniform3fv(U['k' + n], q.k); }
  g.uniform1f(U.tintA, s.tint && b === s.n - 1 ? clamp(1 - (5 - cur) * 16, 0, 1) : 0); g.uniform4fv(U.box, NAILS[s.key]); g.uniform2f(U.rows, prev, color); g.uniform1f(U.tintF, fade);
  g.drawArrays(g.TRIANGLE_STRIP, 0, 4); return more;
};

// ---------- Cuộn ----------
const layout = () => {
  const st = canvas.parentNode, cw = st.clientWidth, ch = st.clientHeight, d = Math.min(devicePixelRatio || 1, Math.max(1, 1920 / Math.max(cw, ch)));   // ảnh gốc không nét hơn mức này
  const w = Math.round(cw * d), h = Math.round(ch * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } W = w; H = h;
  set = open(W / H < .8 ? 'p' : 'l'); nook = nookAt(set, W / cw);
  const top = document.getElementById('tour').getBoundingClientRect().top + scrollY, vh = innerHeight, narrow = innerWidth <= 760;
  marks = steps.map((s, i) => { const r = s.getBoundingClientRect(), c = s.querySelector('.card')?.getBoundingClientRect(); return i === 0 ? top : i === steps.length - 1 ? r.bottom + scrollY - vh : narrow && s.matches('.music') ? c.top + scrollY - Math.max(vh - 62 - c.height - 14, nook.low) : (c ? c.top + c.height / 2 : r.top + r.height / 2) + scrollY - vh * (narrow ? .7 : s.matches('.right') ? .8 : .5); });   // .right: thẻ nằm thấp để không che bàn thờ Ông Địa. 62: thanh Gọi và Zalo ở đáy trên điện thoại
  read(); if (cur >= 0) draw();
};
let rest = 0;
// Khi ngừng cuộn, trôi nhẹ về khung gần nhất để hình đứng yên thật nét. Ở sát chỗ dừng thì về đúng chỗ dừng vì hình ở đó nét nhất
const settle = () => { if (scrollY < marks[marks.length - 1]) { const u = set.u; goal = STOPS.find(v => Math.abs(v - goal) < .08) ?? u.reduce((b, v) => Math.abs(v - goal) < Math.abs(b - goal) ? v : b, u[0]); wake(); } };
const read = () => {
  clearTimeout(rest); rest = setTimeout(settle, 140);
  let i = 0; while (i < marks.length - 2 && scrollY > marks[i + 1]) i++;
  const f = clamp((scrollY - marks[i]) / (marks[i + 1] - marks[i]), 0, 1);
  const a = STOPS[i], b = STOPS[i + 1];
  goal = calm.matches ? f < .5 ? a : b : a + (b - a) * (i < 2 ? f : f * .45 + ease(f) * .55);   // nán lại ở các trạm có chữ
  wake();
};
const tick = now => {
  raf = 0; const dt = clamp((now - last) / 1000, 0, .05); last = now;
  if (scrollY > marks[marks.length - 1] + innerHeight * 1.1) return;
  if (cur < 0 || calm.matches) cur = goal; else { if (goal !== cur) dir = goal > cur ? 1 : -1; cur += (goal - cur) * (1 - Math.exp(-dt * 8)); }
  if (Math.abs(goal - cur) < .0003) cur = goal;
  if (fade < 1) fade = Math.min(1, fade + dt * 4);
  if (draw() || cur !== goal || fade < 1) raf = requestAnimationFrame(tick);
};
const wake = () => { if (!raf && marks.length) { last = performance.now(); raf = requestAnimationFrame(tick); } };
addEventListener('pickcolor', e => { prev = color; color = e.detail; fade = 0; wake(); });
addEventListener('scroll', read, {passive: true});
new ResizeObserver(layout).observe(document.body); addEventListener('resize', layout);
canvas.addEventListener('webglcontextlost', lost);
layout();
window.__tour = {marks: () => marks, at: c => { cur = goal = c; fade = 1; draw(); }, ready: () => set.img.filter(x => x?.ok).length + '/' + set.n, tex: () => [...set.tex.keys()], cam: camera};
})();
