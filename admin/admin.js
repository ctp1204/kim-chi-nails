{
// Link ứng dụng web của mã quan-ly-lich-dat.gs (kết thúc bằng /exec). Link này không bí mật, mật khẩu nằm trong Apps Script.
const ADMIN_URL = 'https://script.google.com/macros/s/AKfycbzTL6bqq2jOvFxJd5AOBQOnvzbEvrwYzrVELBFtNcwTK2RmWYsR-2yiyXj51KyM5AywIQ/exec';
// Cổng đặt lịch của trang chủ, giống BOOKING_URL trong page.js: cho biết giờ nào còn trống và nhận lịch mới
const BOOKING_URL = 'https://script.google.com/macros/s/AKfycbwNbD9SMg-M-ZR15i9jLV4gH7umGihhBhghE4cdMlijbsVny02ArhvCYYdGDxYeJ34J/exec';
// Giữ giống COLORS và SERVICES trong page.js
const MAU = {'Đỏ mận chín': '#a50f2d', 'Cam san hô': '#ff6148', 'Hồng sen': '#ea4c89', 'Hồng sữa': '#f7c4c6', 'Vàng mai': '#f5b301', 'Xanh cốm': '#a9c56c', 'Xanh men sứ': '#2c5fa8', 'Nâu cà phê': '#5a3022'};
const DICH_VU = ['Cắt da, dưỡng móng', 'Sơn gel tay', 'Nối móng gel', 'Ngâm chân, chà gót', 'Sơn gel chân', 'Combo tay và chân', 'Vẽ móng', 'Mắt mèo, tráng gương', 'Tháo gel', 'Sửa một móng gãy'];

const $ = id => document.getElementById(id), KHO = 'kim-chi-admin';
let the = localStorage.getItem(KHO) || '', lich = [], plan = null, coTT = true, loc = 'toi', ban = false, lanCuoi = 0, dangSua = null, khoa = '';

// ---------- Tiện ích ----------
// Ngày giờ luôn tính theo giờ Việt Nam
const vn = (them = 0) => new Date(Date.now() + 7 * 36e5 + them * 864e5).toISOString();
const ngayVN = them => vn(them).slice(0, 10);
const phut = g => { const [h, m] = g.split(':'); return h * 60 + +m; };
const gon = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const dep = d => d.split('-').reverse().join('/');
const huy = x => /huy/.test(gon(x.tt)), chac = x => /xac nhan/.test(gon(x.tt)) && !/chua|cho|doi|huy/.test(gon(x.tt));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };   // chữ của khách chỉ đi qua textContent
const tin = (text, kind = '') => { $('tin').textContent = text; $('tin').className = kind; $('tin').hidden = !text; };

const goi = async (url, body) => {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 40000);
  // Gửi dạng text/plain để trình duyệt không hỏi trước (Apps Script không trả lời kiểu hỏi đó)
  try { return await (await fetch(url, body ? {method: 'POST', body: JSON.stringify(body), headers: {'Content-Type': 'text/plain;charset=utf-8'}, signal: stop.signal} : {signal: stop.signal})).json(); }
  catch { return {ok: false, loi: 'mang'}; }
  finally { clearTimeout(timer); }
};
const LOI = {
  mang: 'Chưa kết nối được, có thể do mạng. Bạn thử lại nhé.',
  sai_mat_khau: 'Mật khẩu chưa đúng.',
  khoa_tam: 'Nhập sai quá nhiều lần. Bạn chờ 10 phút rồi thử lại.',
  chua_dat_mat_khau: 'Chưa đặt mật khẩu. Trong Apps Script, thêm thuộc tính MAT_KHAU có ít nhất 10 ký tự.',
  het_phien: 'Phiên đăng nhập đã hết. Bạn đăng nhập lại nhé.',
  chua_dan_link: 'Chưa có link Google Sheet. Trong Apps Script, thêm thuộc tính SHEET.',
  khong_mo_duoc: 'Apps Script chưa mở được Google Sheet. Kiểm tra link trong thuộc tính SHEET và quyền của tài khoản đã cài.',
  khong_thay_cot: 'Không tìm thấy tab có đủ cột ngày, giờ, tên và điện thoại. Các tab đang có:',
  khong_co_cot_tt: 'Sheet chưa có cột Trạng thái nên chưa xác nhận hoặc hủy được.',
  da_doi: 'Lịch này vừa được sửa trong Sheet. Danh sách đã tải lại, bạn làm lại nhé.',
  ghi_sai: 'Sheet không nhận ngày giờ mới, lịch vẫn giữ như cũ.',
  kin: 'Giờ này vừa có người đặt. Bạn chọn giờ khác nhé.',
  khong_nhan: 'Tiệm không nhận khách vào giờ này. Bạn chọn giờ khác nhé.',
  du_lieu: 'Bạn kiểm tra lại tên và số điện thoại nhé.',
  nhieu: 'Số điện thoại này đã có 3 lịch hẹn sắp tới, hệ thống không nhận thêm.',
};
const noi = t => (LOI[t.loi] || 'Chưa làm được. Bạn thử lại sau ít phút.') + (t.chitiet && ['khong_thay_cot', 'khong_mo_duoc', 'may_chu'].includes(t.loi) ? '\n' + t.chitiet : '');

// ---------- Đăng nhập ----------
const hienCua = text => { the = ''; localStorage.removeItem(KHO); lich = []; $('ds').replaceChildren(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('trong').hidden = $('nut').hidden = true; $('cua').hidden = false; $('loi-vao').textContent = text || ''; $('mk').value = ''; $('mk').focus(); };
$('f-vao').addEventListener('submit', async e => {
  e.preventDefault(); if (ban) return;
  if (!ADMIN_URL) { $('loi-vao').textContent = 'Trang này chưa được nối với Google Sheet.'; return; }
  const b = e.submitter || e.target.querySelector('button'); ban = true; b.disabled = true; b.textContent = 'Đang vào…'; $('loi-vao').textContent = '';
  const t = await goi(ADMIN_URL, {viec: 'vao', matkhau: $('mk').value});
  ban = false; b.disabled = false; b.textContent = 'Đăng nhập';
  if (!t.ok) { $('loi-vao').textContent = noi(t); $('mk').select(); return; }
  the = t.the; localStorage.setItem(KHO, the); $('mk').value = ''; vao();
});
$('ra').addEventListener('click', () => hienCua());

// ---------- Dữ liệu ----------
const hoi = async body => { const t = await goi(ADMIN_URL, {...body, the}); if (t.loi === 'het_phien') hienCua(noi(t)); return t; };
const nhan = t => { lich = t.lich; coTT = t.cott; lanCuoi = Date.now(); ve(); $('chan').textContent = `Đọc từ tab ${t.tab}, cập nhật lúc ${vn().slice(11, 16)}.` + (t.hong ? ` Có ${t.hong} dòng không đọc được ngày hoặc giờ, bạn xem trực tiếp trong Sheet.` : '') + (coTT ? '' : ' ' + LOI.khong_co_cot_tt); };
const taiPlan = async () => { const t = await goi(BOOKING_URL); if (t.ok) plan = t; return t.ok; };
const tai = async im => {
  if (ban || !the) return; ban = true; $('tai').disabled = true; $('tai').textContent = 'Đang tải…';
  const [t] = await Promise.all([hoi({viec: 'xem'}), taiPlan()]);
  ban = false; $('tai').disabled = false; $('tai').textContent = 'Tải lại';
  if (t.ok) { nhan(t); if (!im) tin(''); } else if (the) tin(noi(t) + (lich.length ? '\nĐang hiện lịch đã tải trước đó.' : ''), 'xau');
};
const vao = () => { $('cua').hidden = true; $('trong').hidden = $('nut').hidden = false; $('tom').textContent = 'Đang tải lịch…'; tai(); };
$('tai').addEventListener('click', () => tai());
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lanCuoi > 60000 && !document.querySelector('dialog[open]')) tai(true); });
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]')) tai(true); }, 180000);

// ---------- Danh sách ----------
const THU = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const tenNgay = d => plan?.lich?.find(x => x.ngay === d)?.ten || (d === ngayVN() ? 'Hôm nay' : d === ngayVN(1) ? 'Ngày mai' : THU[new Date(d + 'T00:00Z').getUTCDay()]);
const LOC = [
  ['toi', 'Sắp tới', x => x.ngay >= ngayVN()],
  ['cho', 'Chưa xác nhận', x => x.ngay >= ngayVN() && !huy(x) && !chac(x)],
  ['nay', 'Hôm nay', x => x.ngay === ngayVN()],
  ['mai', 'Ngày mai', x => x.ngay === ngayVN(1)],
  ['tet', 'Tết', x => /Tết/.test(plan?.lich?.find(y => y.ngay === x.ngay)?.ten || '')],
  ['qua', 'Đã qua', x => x.ngay < ngayVN()],
];
$('loc').append(...LOC.map(l => { const b = el('button', '', l[1]); b.type = 'button'; b.dataset.loc = l[0]; b.addEventListener('click', () => { loc = l[0]; $('q').value = ''; ve(); }); return b; }));
$('q').addEventListener('input', () => ve());

const nut = (text, cls, lam) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', () => lam(b)); return b; };
const dong = x => {
  const li = el('li', huy(x) ? 'huy' : ''), giua = el('div'), phu = el('div', 'phu', x.dv), viec = el('div', 'viec'), so = x.dt.replace(/[^0-9+]/g, ''), cu = x.ngay < ngayVN();
  if (x.mau) { if (x.dv) phu.append(', '); const m = el('span', 'son'); if (MAU[x.mau]) { const d = el('span', 'mau'); d.style.background = MAU[x.mau]; m.append(d); } m.append(x.mau); phu.append(m); }
  giua.append(el('div', 'ten', x.ten || 'Chưa có tên'), phu);
  const chung = !huy(x) && lich.filter(y => y.ngay === x.ngay && y.gio === x.gio && !huy(y)).length;
  const them = [x.ma && 'Mã ' + x.ma, chung > 1 && `${chung} khách cùng giờ này`, x.ghichu].filter(Boolean).join(', '); if (them) giua.append(el('div', 'phu', them));
  li.append(el('div', 'gio', x.gio), giua, el('span', 'tt' + (huy(x) ? ' huy' : chac(x) ? ' ok' : ''), x.tt || (coTT ? 'Chưa xác nhận' : '')));
  if (so) { const a = el('a', '', 'Gọi ' + x.dt); a.href = 'tel:' + so; viec.append(a); }
  if (!cu && coTT && !chac(x)) viec.append(nut(huy(x) ? 'Khôi phục' : 'Xác nhận', huy(x) ? '' : 'chinh', b => xacNhan(x, b)));
  if (!cu && !huy(x)) { viec.append(nut('Đổi giờ', '', () => moDoi(x))); if (coTT) viec.append(nut('Hủy lịch', '', () => moHuy(x))); }
  li.append(viec); return li;
};
const ve = () => {
  const q = gon($('q').value.trim()), qs = q.replace(/\D/g, ''), con = lich.filter(x => !huy(x)), dem = k => con.filter(LOC.find(l => l[0] === k)[2]).length;
  $('tom').textContent = `Hôm nay ${dem('nay')} lịch, ngày mai ${dem('mai')} lịch, ${dem('cho')} lịch chưa xác nhận`;
  document.querySelectorAll('#loc button').forEach(b => b.setAttribute('aria-pressed', !q && b.dataset.loc === loc));
  // Khi đang tìm thì tìm trong mọi ngày
  const ds = lich.filter(q ? x => gon(x.ten).includes(q) || (qs.length > 2 && x.dt.replace(/\D/g, '').includes(qs)) : LOC.find(l => l[0] === loc)[2]), nguoc = !q && loc === 'qua' ? -1 : 1;
  ds.sort((a, b) => a.ngay === b.ngay ? phut(a.gio) - phut(b.gio) : (a.ngay < b.ngay ? -1 : 1) * nguoc);
  $('ds').replaceChildren(...[...new Set(ds.map(x => x.ngay))].flatMap(d => {
    const h = el('h2', '', tenNgay(d)), ul = el('ul'), cua = ds.filter(x => x.ngay === d);
    h.append(el('small', '', `${dep(d)}, ${cua.filter(x => !huy(x)).length} lịch`)); ul.append(...cua.map(dong)); return [h, ul];
  }));
  if (!ds.length) $('ds').append(el('p', 'phu', q ? 'Không tìm thấy khách nào khớp.' : 'Chưa có lịch nào trong mục này.'));
};

// ---------- Giờ còn trống ----------
const kinO = (d, g) => (plan?.kin?.[d] || []).includes(g);
const trong = d => plan ? (plan.lich.find(x => x.ngay === d) || {gio: plan.thuong}).gio.filter(g => !kinO(d, g) && (d > ngayVN() || (d === ngayVN() && parseInt(g) > +vn().slice(11, 13)))) : [];
const veGio = muon => { const g = trong($('l-ngay').value); $('l-gio').replaceChildren(...(g.length ? g.map(h => new Option(h, h, false, h === muon)) : [new Option('Hết giờ trống', '')])); };
$('l-ngay').addEventListener('change', () => veGio($('l-gio').value));
// Sau khi đổi, hỏi lại trang đặt lịch xem đã khớp chưa
const doiChieu = async (moLai, dongLai) => {
  if (!await taiPlan()) return ''; ve();
  if (moLai && kinO(...moLai)) return `\nTrên website, ${moLai[1]} ngày ${dep(moLai[0])} vẫn đang là Kín. Bạn xem lại sau vài phút.`;
  if (dongLai && !kinO(...dongLai)) return `\nTrên website, ${dongLai[1]} ngày ${dep(dongLai[0])} vẫn đang trống. Bạn xem lại sau vài phút.`;
  return '';
};

// ---------- Xác nhận, hủy, đổi giờ, thêm ----------
const dongLichCu = async t => { if (t.loi === 'da_doi') { ban = false; await tai(true); } };
const xacNhan = async (x, b) => {
  if (ban) return; ban = true; b.disabled = true; b.textContent = 'Đang ghi…';
  if (huy(x) && await taiPlan() && !trong(x.ngay).includes(x.gio)) { ban = false; ve(); return tin(`Không khôi phục được: ${x.gio} ngày ${dep(x.ngay)} không còn trống.`, 'xau'); }
  const lai = huy(x), t = await hoi({viec: 'trangthai', loai: 'xacnhan', dong: x.dong, van: x.van}); ban = false;
  if (!t.ok) { if (!the) return; ve(); await dongLichCu(t); return tin(noi(t), 'xau'); }
  nhan(t); tin(`Đã xác nhận lịch của ${x.ten}, ${x.gio} ngày ${dep(x.ngay)}.`, 'tot');
  if (lai) $('tin').textContent += await doiChieu(null, [x.ngay, x.gio]);
};
const moHuy = x => { dangSua = x; $('h-phu').textContent = `${x.ten}, ${x.dv}, ${x.gio} ngày ${dep(x.ngay)}. Khách khác sẽ đặt được giờ này.`; $('loi-huy').textContent = ''; $('d-huy').showModal(); };
$('f-huy').addEventListener('submit', async e => {
  e.preventDefault(); if (ban) return; const x = dangSua, b = e.target.querySelector('.do'); ban = true; b.disabled = true; b.textContent = 'Đang ghi…';
  const t = await hoi({viec: 'trangthai', loai: 'huy', dong: x.dong, van: x.van}); ban = false; b.disabled = false; b.textContent = 'Hủy lịch';
  if (!t.ok) { $('loi-huy').textContent = noi(t); return dongLichCu(t); }
  $('d-huy').close(); nhan(t); tin(`Đã hủy lịch của ${x.ten}, ${x.gio} ngày ${dep(x.ngay)}.`, 'tot'); $('tin').textContent += await doiChieu([x.ngay, x.gio]);
});

$('l-dv').append(...DICH_VU.map(d => new Option(d, d, d === 'Sơn gel tay', d === 'Sơn gel tay')));
$('l-mau').append(...['Chọn tại tiệm', ...Object.keys(MAU)].map(m => new Option(m, m)));
const moLich = async (x, ten, phu, luu) => {
  dangSua = x; $('d-ten').textContent = ten; $('d-phu').textContent = phu; $('d-phu').hidden = !phu; $('l-luu').textContent = luu; $('khach').hidden = !!x; $('khach').querySelectorAll('input,select').forEach(i => { i.disabled = !!x; }); $('l-ten').required = $('l-dt').required = !x; $('loi-lich').textContent = '';
  $('l-ngay').min = ngayVN(); $('l-ngay').max = plan?.den || ''; $('l-ngay').value = x ? x.ngay : ngayVN(1); $('l-gio').replaceChildren(new Option('Đang tải…', '')); $('d-lich').showModal();
  if (!await taiPlan() && !plan) $('loi-lich').textContent = 'Chưa tải được giờ còn trống. Bạn đóng rồi mở lại nhé.';
  $('l-ngay').max = plan?.den || ''; veGio();
};
const moDoi = x => moLich(x, 'Đổi ngày giờ', `${x.ten}, ${x.dv}. Đang hẹn ${x.gio} ngày ${dep(x.ngay)}.`, 'Lưu giờ mới');
$('them').addEventListener('click', () => { khoa = ''; $('l-ten').value = $('l-dt').value = ''; moLich(null, 'Thêm lịch', '', 'Thêm lịch'); });
$('f-lich').addEventListener('submit', async e => {
  e.preventDefault(); if (ban) return;
  const x = dangSua, ngay = $('l-ngay').value, b = $('l-luu'), nhanNut = b.textContent; let gio = $('l-gio').value;
  if (!gio) { $('loi-lich').textContent = 'Ngày này hết giờ trống. Bạn chọn ngày khác nhé.'; return; }
  ban = true; b.disabled = true; b.textContent = 'Đang ghi…'; $('loi-lich').textContent = '';
  const xong = () => { ban = false; b.disabled = false; b.textContent = nhanNut; }, hong = text => { xong(); $('loi-lich').textContent = text; };
  if (x) {
    if (!await taiPlan()) return hong(LOI.mang);
    if (!trong(ngay).includes(gio)) { veGio(); return hong(LOI.kin); }
    const t = await hoi({viec: 'doi', dong: x.dong, van: x.van, ngay, gio});
    if (!t.ok) { hong(noi(t)); return dongLichCu(t); }
    xong(); $('d-lich').close(); nhan(t); tin(`Đã đổi lịch của ${x.ten} sang ${gio} ngày ${dep(ngay)}.`, 'tot');
    $('tin').textContent += await doiChieu([x.ngay, x.gio], [ngay, gio]);
  } else {
    const v = {ten: $('l-ten').value.trim(), dienthoai: $('l-dt').value.trim(), dichvu: $('l-dv').value, ngay, gio, mau: $('l-mau').value, website: ''};
    const now = JSON.stringify(v); if (khoa.slice(37) !== now) khoa = crypto.randomUUID() + ' ' + now;   // gửi lại cùng một lịch thì dùng lại mã cũ
    const t = await goi(BOOKING_URL, {...v, khoa: khoa.slice(0, 36)});
    if (t.tinhtrang?.lich) plan = t.tinhtrang;
    if (!t.ok) { if (t.tinhtrang) veGio(gio); return hong(noi(t)); }
    khoa = ''; xong(); $('d-lich').close(); await tai(true); tin(`Đã thêm lịch của ${v.ten}, ${gio} ngày ${dep(ngay)}${t.ma ? `, mã ${t.ma}` : ''}.`, 'tot');
  }
});
document.querySelectorAll('[data-dong]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

if (the && ADMIN_URL) vao(); else hienCua(ADMIN_URL ? '' : 'Trang này chưa được nối với Google Sheet.');
}
