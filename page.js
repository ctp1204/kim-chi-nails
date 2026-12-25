{
// ---------- Nội dung: sửa ở đây ----------
// Link ứng dụng web của Google Sheet (kết thúc bằng /exec). Để trống thì trang chạy ở chế độ xem thử, không gửi đi đâu.
const BOOKING_URL = window.BOOKING_URL || 'https://script.google.com/macros/s/AKfycbwNbD9SMg-M-ZR15i9jLV4gH7umGihhBhghE4cdMlijbsVny02ArhvCYYdGDxYeJ34J/exec';
// Máy chủ của trang /admin (giống ADMIN_URL trong admin/admin.js). Chỉ dùng khi máy này đã đăng nhập /admin, để hiện tên khách ở ô Kín.
const ADMIN_URL = 'https://script.google.com/macros/s/AKfycbzTL6bqq2jOvFxJd5AOBQOnvzbEvrwYzrVELBFtNcwTK2RmWYsR-2yiyXj51KyM5AywIQ/exec';
const PHONE = '0977.389.776';
const COLORS = [
  ['Đỏ mận chín', '#a50f2d', 'hợp với da ngăm, sang và ấm.'],
  ['Cam san hô', '#ff6148', 'tươi, hợp đi biển và áo trắng.'],
  ['Hồng sen', '#ea4c89', 'nổi bật mà vẫn dịu.'],
  ['Hồng sữa', '#f7c4c6', 'nhẹ, hợp đi làm mỗi ngày.'],
  ['Vàng mai', '#f5b301', 'rực rỡ cho những ngày Tết.'],
  ['Xanh cốm', '#a9c56c', 'lạ, trẻ, hợp móng ngắn.'],
  ['Xanh men sứ', '#2c5fa8', 'mát, hợp vẽ hoa văn trắng.'],
  ['Nâu cà phê', '#5a3022', 'trầm, hợp áo len và trang sức vàng.'],
];
const PRICES = [
  ['Tay', [['Cắt da, dưỡng móng', '30 phút', '80.000đ'], ['Sơn gel tay', '60 phút', '180.000đ'], ['Nối móng gel', '120 phút', '350.000đ']]],
  ['Chân', [['Ngâm chân, chà gót', '45 phút', '150.000đ'], ['Sơn gel chân', '60 phút', '180.000đ'], ['Combo tay và chân', '100 phút', '320.000đ']]],
  ['Vẽ và đính', [['Vẽ móng', 'tính theo ngón', 'từ 20.000đ'], ['Mắt mèo, tráng gương', 'cộng thêm vào sơn gel', '70.000đ']]],
  ['Tháo và sửa', [['Tháo gel', '20 phút', '50.000đ'], ['Sửa một móng gãy', '15 phút', '30.000đ']]],
];

// Giờ nhận khách mặc định. Khi đã nối Google Sheet, trang lấy giờ trong Sheet thay cho phần này.
const TET_HOURS = [6, 8, 10, 12, 14, 16, 18, 20, 22].map(h => h + ':00');
let plan = {
  thuong: ['8:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'],
  lich: [
    {ngay: '2027-02-01', ten: '25 Tết', gio: TET_HOURS}, {ngay: '2027-02-02', ten: '26 Tết', gio: TET_HOURS},
    {ngay: '2027-02-03', ten: '27 Tết', gio: TET_HOURS}, {ngay: '2027-02-04', ten: '28 Tết', gio: TET_HOURS},
    {ngay: '2027-02-05', ten: '29 Tết', gio: TET_HOURS.slice(0, 4)},
    {ngay: '2027-02-06', ten: 'Mùng 1 Tết', gio: []}, {ngay: '2027-02-07', ten: 'Mùng 2 Tết', gio: []}, {ngay: '2027-02-08', ten: 'Mùng 3 Tết', gio: []},
  ],
  kin: {}, den: '',
};

const $ = id => document.getElementById(id);
$('prices').innerHTML = PRICES.map(([g, r]) => `<div><h3>${g}</h3><ul>${r.map(([n, t, p]) => `<li><span>${n}</span><b>${p}</b><small>${t}</small></li>`).join('')}</ul></div>`).join('');
$('f-dv').innerHTML = PRICES.map(([g, r]) => `<optgroup label="${g}">${r.map(([n, , p]) => `<option${n === 'Sơn gel tay' ? ' selected' : ''} value="${n}">${n}, ${p}</option>`).join('')}</optgroup>`).join('');

// ---------- Cuộn mượt ----------
// Tự cuộn thay cho scroll-behavior của trình duyệt: kiểu đó cuộn quãng nào cũng xong trong chưa tới 1 giây, lướt qua đoạn 3D rất gắt
const still = matchMedia('(prefers-reduced-motion: reduce)');
let gliding = 0;
const stopGlide = () => { cancelAnimationFrame(gliding); gliding = 0; };
const glide = (el, end, then) => {
  stopGlide();
  const goal = () => { const r = el.getBoundingClientRect(); return Math.min(document.documentElement.scrollHeight - innerHeight, Math.max(0, scrollY + (end ? r.bottom - innerHeight : r.top - 64))); };   // 64: chừa thanh đầu trang
  const from = scrollY, ms = still.matches ? 0 : Math.min(1800, 420 + Math.abs(goal() - from) * .2), t0 = performance.now();
  const step = now => {
    const t = ms ? Math.min(1, Math.max(0, now - t0) / ms) : 1, k = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
    scrollTo(0, from + (goal() - from) * k);
    if (t < 1) gliding = requestAnimationFrame(step); else { gliding = 0; then?.(); }
  };
  gliding = requestAnimationFrame(step);
};
// Khách tự cuộn hoặc chạm vào trang thì nhường ngay
for (const e of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(e, stopGlide, {passive: true});
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]'); if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const el = document.getElementById(a.hash.slice(1)); if (!el) return;
  e.preventDefault(); try { if (location.hash !== a.hash) history.pushState(null, '', a.hash); } catch { /* khung xem thử không cho đổi địa chỉ */ }
  glide(el, false, () => { if (!el.hasAttribute('tabindex')) { el.tabIndex = -1; el.style.outline = 'none'; } el.focus({preventScroll: true}); });   // để phím Tab đi tiếp từ mục vừa tới
});

// ---------- Nhạc xuân ----------
// Video YouTube nằm trên màn hình iMac ở quầy: scene.js đặt khung #tv vào đó. Muốn đổi bài: thay mã video, là phần sau "v=" trong đường dẫn YouTube, rồi sửa tên bài trong index.html
const SONG = 'uZrgNnSWN5s', song = $('song'), mute = $('mute'), tv = $('tv');
let player = null, singing = false, wanted = false, resume = false, late = 0, near = 0;
const sung = on => {
  clearTimeout(late); singing = on; song.textContent = on ? 'Tắt nhạc' : 'Bật nhạc xuân'; mute.hidden = false; mute.classList.toggle('on', on); mute.setAttribute('aria-label', on ? 'Tắt nhạc' : 'Bật nhạc xuân');
};
const stop = () => { wanted = false; player.pauseVideo(); sung(false); };
const drop = () => { player?.destroy?.(); player = null; if (singing) sung(false); };
const flop = () => { drop(); clearTimeout(late); if (wanted) song.textContent = 'Chưa phát được, bấm lại nhé'; wanted = false; };
const tuneIn = () => {
  const box = document.createElement('div'); tv.replaceChildren(box);
  player = new YT.Player(box, {host: 'https://www.youtube-nocookie.com', videoId: SONG, width: '100%', height: '100%', playerVars: {playsinline: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0, hl: 'vi'}, events: {
    onReady: () => { player.getIframe().title = 'Video nhạc xuân'; player.setVolume(60); if (wanted) player.playVideo(); },
    onStateChange: e => { if (e.data === 1) sung(true); else if (e.data === 0) { player.seekTo(0); player.playVideo(); } else if (e.data === 2 && singing) sung(false); },
    onError: flop
  }});
};
const load = () => {
  if (player) return; if (window.YT?.Player) return tuneIn();
  player = {}; window.onYouTubeIframeAPIReady = tuneIn;
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = flop; document.head.append(s);
};
const play = () => {
  wanted = true; song.textContent = 'Đang mở nhạc…'; clearTimeout(late); late = setTimeout(() => { song.textContent = 'Bấm ▶ trong video'; }, 6000);   // có điện thoại chỉ cho phát khi bấm thẳng vào video
  player ? player.playVideo?.() : load();
};
// Sắp tới iMac thì hiện ảnh bìa của video. Dừng lại ở đó mới tải YouTube, ai chỉ lướt qua thì không phải tải
const cover = new IntersectionObserver(([e]) => { if (e.isIntersecting) { cover.disconnect(); tv.style.backgroundImage = `url(https://i.ytimg.com/vi_webp/${SONG}/sddefault.webp)`; } }, {rootMargin: '100%'});
cover.observe(document.querySelector('.step.music'));
new IntersectionObserver(([e]) => { clearTimeout(near); if (e.isIntersecting) near = setTimeout(load, 700); }, {threshold: .6}).observe(song.parentNode);
tv.addEventListener('click', play);   // chỉ nhận được khi video chưa tải xong, tải xong thì cú bấm vào thẳng YouTube
addEventListener('scenelost', () => { drop(); song.before(tv); });   // không dựng được cảnh thì xem video ngay trong thẻ
for (const b of [song, mute]) b.addEventListener('click', () => singing ? stop() : play());
// Khách chuyển sang thẻ khác hoặc tắt màn hình thì ngừng, quay lại thì phát tiếp
document.addEventListener('visibilitychange', () => { if (document.hidden) { resume = singing; if (singing) player.pauseVideo(); } else if (resume) { resume = false; player.playVideo(); } });

// ---------- Chọn màu ----------
$('swatches').innerHTML = COLORS.map(([n, c], i) => `<label style="--c:${c}" title="${n}"><input type="radio" name="mauson" id="mau-${i}" value="${i}" aria-label="${n}"${i ? '' : ' checked'}></label>`).join('');
const pick = i => {
  const [n, c, note] = COLORS[i];
  document.documentElement.style.setProperty('--pick', c);
  $('cname').textContent = n + ':'; $('cnote').textContent = note; $('cname2').textContent = n;
  window.pickedColor = i;
  dispatchEvent(new CustomEvent('pickcolor', {detail: i}));
};
$('swatches').addEventListener('change', e => pick(+e.target.value));
pick(0);
$('again').addEventListener('click', e => {
  e.preventDefault();
  glide(document.querySelector('.step.last'), true, () => $('swatches').querySelector(':checked').focus({preventScroll: true}));
});

// ---------- Mẫu móng ----------
const NAIL = 'M50 4C76 4 88 52 88 96c0 34-12 58-38 58S12 130 12 96C12 52 24 4 50 4Z';
const flower = (x, y, s, c, m) => `<g transform="translate(${x} ${y}) scale(${s})">${[0,72,144,216,288].map(a => `<ellipse cy="-9" rx="6.5" ry="9" fill="${c}" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="${m}"/></g>`;
const checks = Array.from({length: 48}, (_, i) => { const x = i % 6, y = i / 6 | 0; return (x + y) % 2 ? '' : `<path fill="#fff4ec" d="M${x*17} ${y*20}h17v20h-17z"/>`; }).join('');
const LOOKS = [
  ['Một màu bóng', 'Theo màu bạn đã chọn', '#ffd0d6', '#3a0a1a', () => '<path fill="var(--pick)" d="M0 0h100v160H0z"/>'],
  ['Đầu móng trắng', 'Kiểu Pháp, viền mảnh', '#a50f2d', '#fff', () => '<path fill="#f8c9c4" d="M0 0h100v160H0z"/><path fill="#fff" d="M0 0h100v62Q50 22 0 62z"/>'],
  ['Hoa đào', 'Vẽ tay trên hai ngón', '#ffc93c', '#3a0a1a', i => i === 1 ? '<path fill="#c2163a" d="M0 0h100v160H0z"/>' : `<path fill="#fff1ee" d="M0 0h100v160H0z"/><path d="M20 156Q40 100 72 40M46 98Q30 84 28 66" fill="none" stroke="#6b3a2a" stroke-width="3"/>${flower(66,52,1.3,'#f0668f','#ffc93c')}${flower(30,70,1,'#f58fae','#ffc93c')}${flower(48,112,1.5,'#f0668f','#ffc93c')}`],
  ['Mắt mèo', 'Ánh nhũ chạy theo tay', '#f59fb4', '#3a0a1a', () => '<path fill="#3d0b2e" d="M0 0h100v160H0z"/><path fill="url(#cat)" d="M0 0h100v160H0z"/>'],
  ['Caro', 'Xanh men sứ và kem', '#5c1028', '#ffe3e6', i => i === 1 ? '<path fill="#fff4ec" d="M0 0h100v160H0z"/>' + flower(50,88,1.9,'#2c5fa8','#ffc93c') : `<path fill="#2c5fa8" d="M0 0h100v160H0z"/>${checks}`],
  ['Loang màu', 'Cam san hô sang hồng sữa', '#ffe3e6', '#3a0a1a', () => '<path fill="url(#omb)" d="M0 0h100v160H0z"/>'],
];
$('looks').innerHTML = `<svg width="0" height="0" style="position:absolute;width:0" aria-hidden="true"><defs><clipPath id="nail"><path d="${NAIL}"/></clipPath><linearGradient id="omb" x2="0" y2="1"><stop stop-color="#ff5a45"/><stop offset=".85" stop-color="#fbd3cf"/></linearGradient><linearGradient id="cat" x1="0" y1=".2" x2="1" y2=".7"><stop offset=".25" stop-color="#b0579a" stop-opacity="0"/><stop offset=".5" stop-color="#ffd9f3"/><stop offset=".75" stop-color="#b0579a" stop-opacity="0"/></linearGradient></defs></svg>` +
  LOOKS.map(([n, d, g, t, f]) => `<figure style="--g:${g};--t:${t}"><svg viewBox="0 0 300 190" aria-hidden="true">${[0,1,2].map(i => `<g transform="translate(${[14,100,186][i]} ${[26,6,26][i]}) rotate(${[-7,0,7][i]} 50 150)"><path d="${NAIL}" fill="#00000026" transform="translate(6 7)"/><g clip-path="url(#nail)">${f(i)}<path d="M100 20v150H30C74 150 86 90 74 20Z" fill="#00000014"/></g><path d="M34 36c-8 16-11 34-10 54" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="6" stroke-linecap="round"/></g>`).join('')}</svg><figcaption><h3>${n}</h3><p>${d}</p></figcaption></figure>`).join('');

// ---------- Đặt lịch ----------
// Ngày giờ luôn tính theo giờ Việt Nam, kể cả khi khách mở trang ở nước ngoài
const vn = (t = Date.now()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'}).formatToParts(t).map(x => [x.type, x.value])); return {day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour}; };
const nice = d => d.split('-').reverse().map(Number).join('/');
const planned = day => (plan.lich.find(x => x.ngay === day) || {gio: plan.thuong}).gio;
const taken = (day, h) => (plan.kin[day] || []).includes(h);
const past = (day, h) => { const n = vn(); return day < n.day || (day === n.day && parseInt(h) <= n.hour); };
const free = day => planned(day).filter(h => !taken(day, h) && !past(day, h));
const say = (text, kind = '') => { $('done').textContent = text; $('done').className = 'wide ' + kind; };

const mark = () => document.querySelectorAll('#days button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === $('f-ngay').value && b.dataset.h === $('f-gio').value));
const hours = want => {
  const list = free($('f-ngay').value), keep = want || $('f-gio').value || '14:00', s = $('f-gio');
  s.replaceChildren(...(list.length ? [...(list.includes(keep) ? [] : [new Option('Chọn giờ', '', true, true)]), ...list.map(h => new Option(h, h, false, h === keep))] : [new Option('Ngày này hết chỗ', '')]));
  mark();
};
const drawDays = () => {
  hideTip();
  $('days').replaceChildren(...plan.lich.filter(x => x.gio.length && /Tết/.test(x.ten)).map(x => {
    const row = document.createElement('div'), h3 = document.createElement('h3'), small = document.createElement('small'), slots = document.createElement('div');
    row.className = 'day'; slots.className = 'slots'; h3.textContent = x.ten; small.textContent = x.ngay.split('-').reverse().join('/'); h3.append(small);
    for (const h of [...new Set([...TET_HOURS, ...x.gio])].sort((a, b) => parseInt(a) - parseInt(b))) {
      const open = x.gio.includes(h) && !past(x.ngay, h), full = open && taken(x.ngay, h), e = document.createElement(open && !full ? 'button' : 'span'), name = h.replace(':00', 'h').replace(':', 'h');
      if (open && !full) { e.type = 'button'; e.dataset.d = x.ngay; e.dataset.h = h; e.setAttribute('aria-label', `${x.ten}, ${name}`); e.textContent = name; }
      else { e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${name}, ${full ? 'đã có người đặt' : 'không nhận khách'}`); e.textContent = full ? 'Kín' : '×'; if (full) { e.className = 'full'; e.dataset.d = x.ngay; e.dataset.h = h; e.tabIndex = 0; } }
      slots.append(e);
    }
    row.append(h3, slots); return row;
  }));
  mark();
};
const apply = t => { if (!t || !Array.isArray(t.lich) || !Array.isArray(t.thuong)) return; plan = {thuong: t.thuong, lich: t.lich, kin: t.kin || {}, den: t.den || ''}; $('f-ngay').max = plan.den; drawDays(); hours(); };

const call = async (body, url = BOOKING_URL) => {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30000);
  // Gửi dạng text/plain để trình duyệt không hỏi trước (Apps Script không trả lời kiểu hỏi đó)
  try { return await (await fetch(url, body ? {method: 'POST', body: JSON.stringify(body), headers: {'Content-Type': 'text/plain;charset=utf-8'}, signal: stop.signal} : {signal: stop.signal})).json(); }
  finally { clearTimeout(timer); }
};
// Bản xem thử trên claude.ai chặn mọi kết nối ra ngoài: khi đó nói rõ là lịch chưa được gửi
let blocked = false;
document.addEventListener('securitypolicyviolation', e => { if (/^connect-src|^default-src/.test(e.effectiveDirective) && BOOKING_URL.startsWith(new URL(e.blockedURI, location.href).origin)) blocked = true; });
let seen = 0;
const refresh = async () => { if (!BOOKING_URL || Date.now() - seen < 20000) return; seen = Date.now(); loadGuests(); try { const t = await call(); if (t.ok) apply(t); } catch { /* giữ giờ mặc định, máy chủ vẫn kiểm tra lại khi gửi */ } };

// ---------- Popup ở ô Kín ----------
// Tên khách là thông tin riêng: chỉ máy đã đăng nhập /admin mới tải và thấy tên, khách khác chỉ thấy giờ này đã có người đặt
let guests = null, shown = null;   // null: khách thường, 'cho': đang tải, 'het': cần đăng nhập lại, mảng: danh sách lịch
const loadGuests = async () => {
  let the = ''; try { the = localStorage.getItem('kim-chi-admin'); } catch { /* trình duyệt chặn lưu trữ */ }
  if (!the) { guests = null; return; }
  if (!Array.isArray(guests)) guests = 'cho';
  try { const t = await call({viec: 'xem', the}, ADMIN_URL); guests = t.ok ? t.lich.filter(x => !/huy/i.test(x.tt.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) : t.loi === 'het_phien' ? 'het' : null; } catch { if (guests === 'cho') guests = null; }
  if (shown) showTip(shown);
};
const tip = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'tip', role: 'tooltip'}));
const line = (tag, text, cls = '') => Object.assign(document.createElement(tag), {textContent: text, className: cls});   // tên do khách tự gõ nên chỉ đưa vào bằng textContent
const showTip = e => {
  const {d, h} = e.dataset, who = Array.isArray(guests) ? guests.filter(x => x.ngay === d && x.gio === h) : [];
  const note = who.length ? [] : guests === 'cho' ? ['Đang tải tên khách…'] : guests === 'het' ? ['Đã có khách đặt', 'Đăng nhập lại trang quản lý để xem tên.'] : ['Đã có khách đặt', 'Bạn chọn giờ khác nhé.'];
  tip.replaceChildren(...who.map(x => {
    const row = line('div', '', 'who'), nail = line('i', ''), text = line('div', '');
    nail.style.background = COLORS.find(([n]) => n === x.mau)?.[1] || '#f59fb4';
    text.append(line('b', x.ten), line('span', [x.dv, x.mau && 'màu ' + x.mau].filter(Boolean).join(', '))); row.append(nail, text); return row;
  }), ...note.map((t, i) => line(i ? 'span' : 'b', t)));
  const r = e.getBoundingClientRect(), w = tip.offsetWidth, t = tip.offsetHeight, mid = r.left + r.width / 2, left = Math.min(Math.max(12, mid - w / 2), document.documentElement.clientWidth - w - 12), below = r.top - t - 14 < 72;   // 72: chừa thanh đầu trang
  tip.style.left = left + scrollX + 'px'; tip.style.top = (below ? r.bottom + 14 : r.top - t - 14) + scrollY + 'px'; tip.style.setProperty('--x', mid - left + 'px');
  tip.className = below ? 'on below' : 'on'; shown = e; e.setAttribute('aria-describedby', 'tip');
};
const hideTip = () => { shown?.removeAttribute('aria-describedby'); shown = null; tip.classList.remove('on'); };
for (const on of ['mouseover', 'focusin']) $('days').addEventListener(on, e => { const f = e.target.closest('.full'); if (f) showTip(f); });
for (const off of ['mouseout', 'focusout']) $('days').addEventListener(off, hideTip);
addEventListener('keydown', e => e.key === 'Escape' && hideTip());
addEventListener('resize', hideTip);

$('f-ngay').min = vn().day; $('f-ngay').value = vn(Date.now() + 864e5).day;
drawDays(); hours(); refresh();
document.addEventListener('visibilitychange', () => document.hidden || refresh());

$('days').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $('f-ngay').value = b.dataset.d; hours(b.dataset.h); say('');
  glide($('dat'), false, () => $('f-ten').focus({preventScroll: true}));
});
$('f-ngay').addEventListener('change', () => { hours(); say(''); });
$('f-gio').addEventListener('change', mark);

let key = '', sending = false;
const ERR = {
  kin: () => 'Giờ này vừa có người đặt trước. Bạn chọn giờ khác giúp tiệm nhé.',
  khong_nhan: () => 'Tiệm không nhận khách vào giờ này. Bạn chọn giờ khác giúp tiệm nhé.',
  du_lieu: () => 'Bạn kiểm tra lại tên và số điện thoại giúp tiệm nhé.',
  nhieu: () => `Số điện thoại này đã có 3 lịch hẹn sắp tới. Bạn gọi ${PHONE} để đặt thêm.`,
};
$('form').addEventListener('submit', async e => {
  e.preventDefault(); if (sending) return;
  const v = {ten: $('f-ten').value.trim(), dienthoai: $('f-dt').value.trim(), dichvu: $('f-dv').value, ngay: $('f-ngay').value, gio: $('f-gio').value, mau: $('cname2').textContent, website: $('f-web').value};
  const sum = `${v.dichvu}, ${v.gio} ngày ${nice(v.ngay)}, màu ${v.mau}`;
  const demo = () => say(`${v.ten}, ${sum}. Đây là bản xem thử nên lịch này chưa được gửi tới tiệm.`);
  if (!BOOKING_URL || blocked) return demo();
  const now = JSON.stringify(v); if (key.slice(37) !== now) key = (crypto.randomUUID?.() || String(Math.random()).slice(2).padEnd(36, '0')) + ' ' + now;   // gửi lại cùng một lịch thì dùng lại mã cũ
  const b = $('send'), label = b.textContent; sending = true; b.disabled = true; b.textContent = 'Đang gửi…'; say('');
  try {
    const t = await call({...v, khoa: key.slice(0, 36)});
    if (t.tinhtrang) apply(t.tinhtrang);
    if (t.ok) { say(`Tiệm đã nhận lịch của ${v.ten}: ${sum}. Mã lịch hẹn ${t.ma}. Tiệm sẽ gọi lại để xác nhận.`, 'good'); key = ''; $('f-ten').value = $('f-dt').value = ''; }
    else say((ERR[t.loi] || (() => `Chưa đặt được lịch. Bạn thử lại sau ít phút, hoặc gọi ${PHONE}.`))(), 'bad');
  } catch { if (blocked) demo(); else say(`Chưa gửi được lịch, có thể do mạng. Bạn bấm gửi lại, hoặc gọi ${PHONE}.`, 'bad'); }
  finally { sending = false; b.disabled = false; b.textContent = label; }
});

// Giữ lại những gì khách đã nhập khi trang được cập nhật
const hot = window.claude?.hot, ids = ['f-ten','f-dt','f-dv','f-ngay','f-gio'];
hot?.snapshot?.(() => ({f: ids.map(i => $(i).value), c: +$('swatches').querySelector(':checked').value}));
hot?.ready?.(s => { if (!s?.f) return; ids.forEach((i, k) => { if (s.f[k]) $(i).value = s.f[k]; }); hours(s.f[4]); if (COLORS[s.c]) { $('mau-' + s.c).checked = true; pick(s.c); } });
}
