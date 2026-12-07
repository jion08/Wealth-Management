/* J-재물관리 - 화면 로직 */
const data = window.__PA_DATA__ || (await import("./data.js?v=20261207-2"));
const CATEGORIES = ["가전", "IT기기", "가구", "생활용품", "도서·문구", "기타"];
const LOCATIONS = ["거실", "내방", "안방", "주방", "베란다", "창고", "욕실", "현관", "서재", "기타"];
const STATUSES = ["사용중", "수리중", "보관중", "폐기"];
const UNITS = ["EA", "개", "대", "세트", "권", "매", "BOX"];

const COLS = {
  chk: { label: "", w: 26, cls: "chk" },
  no: { label: "순번", w: 44, cls: "ctr" },
  status: { label: "상태", w: 62, cls: "ctr" },
  mgmtNo: { label: "관리번호", w: 116 },
  name: { label: "품명", w: 168 },
  spec: { label: "규격/모델명", w: 158 },
  category: { label: "분류", w: 76, cls: "ctr" },
  location: { label: "보관장소", w: 78, cls: "ctr" },
  acqDate: { label: "취득일자", w: 88, cls: "ctr" },
  qty: { label: "수량", w: 52, cls: "num" },
  unit: { label: "단위", w: 46, cls: "ctr" },
  unitPrice: { label: "취득단가", w: 88, cls: "num" },
  amount: { label: "금액", w: 104, cls: "num" },
  disposeDate: { label: "폐기일자", w: 88, cls: "ctr" },
  disposeReason: { label: "폐기사유", w: 140 }
};

const SCREENS = {
  assets: {
    title: "재물관리", crumb: ["재물관리", "물품대장"], gridTitle: "물품대장", id: "PA-1010",
    cols: ["status", "mgmtNo", "name", "spec", "category", "location", "qty", "unit", "unitPrice", "amount"],
    mode: "ledger"
  },
  item: {
    title: "품목등록", crumb: ["재물관리", "품목등록"], gridTitle: "최근 등록 품목", id: "PA-1020",
    cols: ["mgmtNo", "acqDate", "name", "spec", "category", "location", "qty", "unit", "amount"],
    mode: "ledger"
  },
  place: {
    title: "장소별조회", crumb: ["재물관리", "장소별조회"], gridTitle: "보관장소별 물품", id: "PA-1030",
    cols: ["location", "status", "mgmtNo", "name", "spec", "category", "qty", "unit", "amount"],
    mode: "place"
  },
  history: {
    title: "취득/변동", crumb: ["재물관리", "취득/변동"], gridTitle: "취득·변동 내역", id: "PA-1040",
    mode: "history"
  },
  dispose: {
    title: "폐기관리", crumb: ["재물관리", "폐기관리"], gridTitle: "폐기 대상 물품", id: "PA-1050",
    cols: ["status", "mgmtNo", "name", "spec", "category", "location", "qty", "amount", "disposeDate", "disposeReason"],
    mode: "dispose"
  }
};

const state = {
  user: null,
  assets: [],
  loaded: false,
  screen: "assets",
  tabs: ["assets"],
  lnbTab: "menu",
  collapsed: new Set(["m2", "m3"]),
  selectedId: null,
  checked: new Set(),
  sort: { key: "mgmtNo", dir: 1 },
  search: "",
  year: "2026",
  placeFilter: null,
  histFrom: "",
  histTo: "",
  histType: "all",
  disposeMode: "all",
  form: null,
  busy: false,
  dataError: ""
};

let unsubAssets = null;
let bound = false;

/* ---------------- 유틸 ---------------- */
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtNum = (n) => (Number(n) || 0).toLocaleString("ko-KR");
const toNum = (v) => {
  const n = Number(String(v == null ? "" : v).replace(/[^0-9.-]/g, ""));
  return isFinite(n) ? n : 0;
};
const today = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const opts = (list, cur) => list.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
const stamp = (v) => {
  if (!v) return "";
  let d = null;
  if (typeof v === "string") d = new Date(v);
  else if (v && typeof v.toDate === "function") d = v.toDate();
  else if (v instanceof Date) d = v;
  if (!d || isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") +
    " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};
const stampShort = (v) => {
  if (!v) return "";
  const d = typeof v === "string" ? new Date(v) : (v && v.toDate ? v.toDate() : null);
  if (!d || isNaN(d.getTime())) return String(v).slice(0, 10);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") +
    " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};

function status(msg) {
  const el = $("statusLeft");
  if (el) el.textContent = msg;
}
function conn(kind, title) {
  const dot = $("connDot");
  if (!dot) return;
  dot.className = "dot" + (kind === "ok" ? "" : kind === "err" ? " err" : " off");
  if (title) dot.title = title;
}

function showModal({ title = "알림", message = "", sub = "", buttons = [{ label: "확인", value: true, primary: true }] }) {
  return new Promise((resolve) => {
    const root = $("modalRoot");
    root.innerHTML =
      '<div class="modal-back"><div class="modal">' +
      '<div class="modal-head">' + esc(title) + "</div>" +
      '<div class="modal-body">' + message + (sub ? '<div class="sub">' + sub + "</div>" : "") + "</div>" +
      '<div class="modal-foot">' +
      buttons.map((b, i) => '<button type="button" data-i="' + i + '" class="' + (b.primary ? "primary" : "") + '">' + esc(b.label) + "</button>").join("") +
      "</div></div></div>";
    root.querySelectorAll(".modal-foot button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = buttons[Number(btn.dataset.i)].value;
        root.innerHTML = "";
        resolve(val);
      });
    });
  });
}

/* ---------------- 인증 ---------------- */
function loginMessage(msg, isError) {
  const el = $("loginMsg");
  if (!el) return;
  if (!msg) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  el.className = "login-note" + (isError ? " err" : "");
  el.innerHTML = msg;
}

function boot() {
  bindGlobal();
  try {
    data.initAuth({
      onUser: (user) => {
        if (!user) {
          state.user = null;
          if (unsubAssets) { unsubAssets(); unsubAssets = null; }
          $("appView").hidden = true;
          $("loginView").hidden = false;
          $("googleLoginBtn").disabled = false;
          $("googleLoginBtn").textContent = "Google 계정으로 로그인";
          return;
        }
        state.user = user;
        $("userEmail").textContent = user.email;
        $("loginView").hidden = true;
        $("appView").hidden = false;
        loginMessage("", false);
        if (!state.form) state.form = blankForm();
        render();
        startData();
      },
      onNotice: (msg) => loginMessage(esc(msg), true)
    });
  } catch (err) {
    loginMessage("초기화 오류: " + esc(err.message || String(err)), true);
  }
}

function startData() {
  if (unsubAssets) return;
  $("loadingVeil").hidden = false;
  unsubAssets = data.watchAssets(
    (rows) => {
      state.assets = rows;
      state.loaded = true;
      state.dataError = "";
      $("loadingVeil").hidden = true;
      $("backupInfo").textContent = rows.length + "건";
      conn("ok", "정상 연결");
      $("speedTag").textContent = (42 + Math.random() * 90).toFixed(2);
      if (state.selectedId && !rows.some((a) => a.id === state.selectedId)) state.selectedId = null;
      const active = document.activeElement;
      if (active && active.id && active.id.indexOf("f_") === 0) rerenderGrid();
      else render();
      status("자료를 불러왔습니다. (" + rows.length + "건)");
    },
    (err) => {
      state.loaded = true;
      state.dataError = data.errorText(err);
      $("loadingVeil").hidden = true;
      conn("err", "연결 오류");
      status("오류: " + state.dataError);
      render();
    }
  );
}

/* ---------------- 화면 렌더 ---------------- */
function blankForm() {
  return {
    id: null,
    mgmtNo: nextMgmtNo(),
    acqDate: today(),
    status: "사용중",
    name: "",
    spec: "",
    category: "가전",
    location: "거실",
    qty: 1,
    unit: "EA",
    unitPrice: 0,
    amount: 0,
    note: "",
    disposeDate: "",
    disposeReason: "",
    createdAt: null,
    updatedAt: null
  };
}

function nextMgmtNo() {
  const year = new Date().getFullYear();
  const prefix = "MJ-" + year + "-";
  let max = 0;
  state.assets.forEach((a) => {
    const no = String(a.mgmtNo || "");
    if (no.indexOf(prefix) === 0) {
      const n = parseInt(no.slice(prefix.length), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  });
  return prefix + String(max + 1).padStart(4, "0");
}

function render() {
  const cfg = SCREENS[state.screen];
  renderGnb();
  renderPath(cfg);
  renderLnb();
  renderMdi();
  if (cfg.mode === "ledger") renderLedger(cfg);
  else if (cfg.mode === "place") renderPlace(cfg);
  else if (cfg.mode === "history") renderHistory(cfg);
  else if (cfg.mode === "dispose") renderDispose(cfg);
  $("statusRight").textContent = (state.user ? "사용자 " + state.user.email + " | " : "") +
    "서버 Firebase Firestore | " + SCREENS[state.screen].title;
}

function renderGnb() {
  document.querySelectorAll("#gnb [data-screen]").forEach((b) => {
    b.classList.toggle("on", b.dataset.screen === state.screen);
  });
}

function renderPath(cfg) {
  $("pathMain").textContent = cfg.crumb[0];
  $("pathSub").innerHTML = "&gt; " + esc(cfg.crumb[1]) + " <i>|</i> 화면ID " + esc(cfg.id || "PA-0000");
}

function renderLnb() {
  const body = $("lnbBody");
  document.querySelectorAll(".lnb-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.lnbtab === state.lnbTab));
  if (state.lnbTab === "fav") {
    body.innerHTML = [
      ["assets", "물품대장"],
      ["place", "장소별조회"],
      ["dispose", "폐기관리"]
    ].map(([k, t]) =>
      '<div class="tree-item' + (state.screen === k ? " on" : "") + '" data-screen="' + k + '"><span class="tw">·</span><span class="ico">★</span>' + esc(t) + '<span class="fav">★</span></div>'
    ).join("");
    return;
  }
  const menu = [
    { key: "m1", label: "재물관리", items: [["assets", "물품대장"], ["item", "품목등록"], ["place", "장소별조회"], ["history", "취득/변동"], ["dispose", "폐기관리"]] },
    { key: "m2", label: "기준정보", todo: ["분류코드", "보관장소", "단위코드"] },
    { key: "m3", label: "부가기능", todo: ["통계현황", "자료정리"] }
  ];
  body.innerHTML = menu.map((g) => {
    const closed = state.collapsed.has(g.key);
    const head = '<div class="tree-item root' + (g.key === "m1" && !closed ? " on" : "") + '" data-toggle="' + g.key + '">' +
      '<span class="tw">' + (closed ? "▸" : "▾") + '</span><span class="ico">▤</span>' + esc(g.label) + "</div>";
    if (closed) return head;
    if (g.items) {
      return head + g.items.map(([k, t]) =>
        '<div class="tree-item lv1' + (state.screen === k ? " on" : "") + '" data-screen="' + k + '"><span class="tw"></span><span class="ico">└</span>' + esc(t) + "</div>"
      ).join("");
    }
    return head + g.todo.map((t) => '<div class="tree-item lv1" data-todo="' + esc(t) + '"><span class="tw"></span><span class="ico">└</span>' + esc(t) + "</div>").join("");
  }).join("");
}

function renderMdi() {
  $("mdiTabs").innerHTML = state.tabs.map((k) =>
    '<div class="tab' + (k === state.screen ? " on" : "") + '" data-tab="' + k + '">' + esc(SCREENS[k].title) +
    '<span class="x" data-close="' + k + '">×</span></div>'
  ).join("");
}

function headHtml(cfg, extraButtons) {
  const withForm = cfg.mode === "ledger";
  return '<div class="screen-head"><div class="title"><h2>' + esc(cfg.title) + "</h2>" +
    '<span class="sub">' + esc(cfg.crumb.join(" > ")) + "</span></div>" +
    '<div class="actions">' +
    '<button type="button" data-act="refresh">조회</button>' +
    (withForm ? '<button type="button" data-act="new">신규</button>' : "") +
    '<button type="button" data-act="delete" class="warn">삭제</button>' +
    (withForm ? '<button type="button" data-act="save" class="primary">저장</button>' : "") +
    '<span class="divider"></span>' +
    '<button type="button" data-act="print" class="primary">출력</button>' +
    '<button type="button" data-act="export">JSON내보내기</button>' +
    '<button type="button" data-act="import">JSON가져오기</button>' +
    (extraButtons || "") +
    "</div></div>";
}

/* ---- 공통 그리드 ---- */
function currentRows() {
  let rows = state.assets.slice();
  const s = state.search.trim().toLowerCase();
  if (s) {
    rows = rows.filter((a) =>
      [a.mgmtNo, a.name, a.spec, a.category, a.location, a.note, a.status]
        .some((v) => String(v || "").toLowerCase().indexOf(s) >= 0)
    );
  }
  return rows;
}

function yearFilter(rows) {
  if (state.year === "all") return rows;
  return rows.filter((a) => String(a.acqDate || "").slice(0, 4) === state.year);
}

function sortRows(rows, key, dir) {
  const numKeys = ["qty", "unitPrice", "amount"];
  const val = (a) => {
    if (key === "amount") return toNum(a.qty) * toNum(a.unitPrice);
    if (numKeys.indexOf(key) >= 0) return toNum(a[key]);
    return String(a[key] || "");
  };
  return rows.sort((x, y) => {
    const a = val(x), b = val(y);
    if (typeof a === "number" && typeof b === "number") return (a - b) * dir;
    return String(a).localeCompare(String(b), "ko") * dir;
  });
}

function cellValue(a, key) {
  if (key === "amount") return fmtNum(toNum(a.qty) * toNum(a.unitPrice));
  if (key === "unitPrice") return fmtNum(a.unitPrice);
  if (key === "qty") return fmtNum(a.qty);
  if (key === "status") return '<span class="badge s-' + esc(a.status) + '">' + esc(a.status || "") + "</span>";
  return esc(a[key]);
}

function gridHtml(cfg, rows, opts2) {
  const o = opts2 || {};
  const list = ["chk", "no"].concat(cfg.cols);
  const head = list.map((k) => {
    if (k === "chk") return '<th class="chk"><input type="checkbox" data-checkall="1"></th>';
    const c = COLS[k];
    const arrow = state.sort.key === k ? '<span class="arrow">' + (state.sort.dir > 0 ? "▲" : "▼") + "</span>" : "";
    return '<th data-sortkey="' + k + '" class="' + (c.cls || "") + '" style="width:' + c.w + 'px">' + esc(c.label) + arrow + "</th>";
  }).join("");

  const body = rows.length
    ? rows.map((a, i) => {
        const on = a.id === state.selectedId ? " on" : "";
        const cells = list.map((k) => {
          if (k === "chk") return '<td class="chk"><input type="checkbox" data-check="' + a.id + '"' + (state.checked.has(a.id) ? " checked" : "") + "></td>";
          if (k === "no") return '<td class="ctr">' + (i + 1) + "</td>";
          const c = COLS[k];
          return '<td class="' + (c.cls || "") + '">' + cellValue(a, k) + "</td>";
        }).join("");
        return '<tr data-id="' + a.id + '" class="' + on.trim() + '" style="height:20px">' + cells + "</tr>";
      }).join("")
    : '<tr><td colspan="' + list.length + '"><div class="grid-empty' + (o.error ? " err" : "") + '">' +
      (o.error ? esc(o.error) : state.loaded ? "조회 결과가 없습니다." : "자료를 불러오는 중입니다...") + "</div></td></tr>";

  const totalQty = rows.reduce((s, a) => s + toNum(a.qty), 0);
  const totalAmt = rows.reduce((s, a) => s + toNum(a.qty) * toNum(a.unitPrice), 0);
  const qtyIdx = list.indexOf("qty");
  const cut = qtyIdx > 0 ? qtyIdx : list.length;
  let foot = '<td colspan="' + cut + '">합 계 (' + rows.length + "건)</td>";
  for (let i = cut; i < list.length; i++) {
    const k = list[i];
    let txt = "";
    if (k === "qty") txt = fmtNum(totalQty);
    if (k === "amount") txt = fmtNum(totalAmt);
    foot += '<td class="' + (COLS[k].cls || "") + '">' + txt + "</td>";
  }

  const colgroup = list.map((k) => '<col style="width:' + (k === "chk" ? 26 : k === "no" ? 44 : COLS[k].w) + 'px">').join("");
  const minW = list.reduce((s, k) => s + (k === "chk" ? 26 : k === "no" ? 44 : COLS[k].w), 0);
  return '<table class="grid-tbl" style="min-width:' + minW + 'px"><colgroup>' + colgroup + "</colgroup><thead><tr>" + head + "</tr></thead><tbody>" + body +
    "</tbody><tfoot><tr>" + foot + "</tr></tfoot></table>";
}

function gridHeadHtml(cfg, rows, info) {
  const sortName = (COLS[state.sort.key] || {}).label || "";
  return '<div class="grid-head"><span class="grid-title">' + esc(cfg.gridTitle) + "</span>" +
    '<span class="grid-info">' + esc(info || "") + (sortName ? " · 정렬: " + esc(sortName) : "") + "</span>" +
    '<span class="right"><button type="button" data-act="selectnone">선택해제</button><button type="button" data-act="print">인쇄</button></span></div>';
}

/* ---- 재물관리 / 품목등록 ---- */
function formHtml() {
  return '<div class="form-wrap"><table class="form-tbl"><colgroup>' +
    '<col style="width:94px"><col style="width:212px"><col style="width:76px"><col style="width:150px"><col style="width:76px"><col style="width:172px"><col>' +
    "</colgroup><tbody>" +
    '<tr class="sec"><td colspan="7">· 물품 기본정보</td></tr>' +
    "<tr><th>관리번호</th><td><input id=\"f_mgmtNo\" type=\"text\" maxlength=\"24\"></td>" +
    "<th>취득일자</th><td><input id=\"f_acqDate\" type=\"date\"></td>" +
    '<th>진행상태</th><td><select id="f_status">' + opts(STATUSES) + "</select></td><td class=\"filler\"></td></tr>" +
    '<tr><th class="req">품명</th><td colspan="5"><input id="f_name" type="text" maxlength="80" placeholder="예) 삼성 냉장고 870L"></td><td class="filler"></td></tr>' +
    "<tr><th>규격/모델명</th><td><input id=\"f_spec\" type=\"text\" maxlength=\"80\" placeholder=\"예) RT62K7000SL\"></td>" +
    '<th>분류</th><td><select id="f_category">' + opts(CATEGORIES) + "</select></td>" +
    '<th>보관장소</th><td><select id="f_location">' + opts(LOCATIONS) + "</select></td><td class=\"filler\"></td></tr>" +
    '<tr><th>수량</th><td><input id="f_qty" class="num" type="number" min="1" step="1"></td>' +
    '<th>단위</th><td><select id="f_unit">' + opts(UNITS) + "</select></td>" +
    '<td colspan="2" class="hint">취득금액 = 수량 × 취득단가 (자동계산)</td><td class="filler"></td></tr>' +
    '<tr class="sec"><td colspan="7">· 취득 정보</td></tr>' +
    '<tr><th>취득단가</th><td><input id="f_unitPrice" class="num" type="text" inputmode="numeric"></td>' +
    '<th>취득금액</th><td><input id="f_amount" class="num" type="text" readonly></td>' +
    '<th>등록일시</th><td><input id="f_created" type="text" readonly></td><td class="filler"></td></tr>' +
    '<tr><th>비고</th><td colspan="5" class="wide"><textarea id="f_note" maxlength="300"></textarea></td><td class="filler"></td></tr>' +
    '<tr><th>관리정보</th><td colspan="5" class="hint" id="f_meta">신규 등록 대기</td><td class="filler"></td></tr>' +
    "</tbody></table></div>";
}

function renderLedger(cfg) {
  if (!state.form) state.form = blankForm();
  const rows = sortRows(yearFilter(currentRows()), state.sort.key, state.sort.dir);
  if (cfg.mode === "ledger" && state.screen === "item") rows.sort((a, b) => String(b.acqDate || "").localeCompare(String(a.acqDate || "")));
  $("content").innerHTML = headHtml(cfg) +
    '<div class="body-scroll">' + formHtml() +
    '<div class="grid-wrap">' + gridHeadHtml(cfg, rows, yearFilter(currentRows()).length + "건" + (state.search ? " / 검색어 '" + state.search + "'" : "")) +
    '<div class="grid-scroll"><div id="gridHost">' + gridHtml(cfg, rows, { error: state.dataError }) + "</div></div></div></div>";
  fillForm();
  bindFormEvents();
}

function fillForm() {
  const f = state.form || blankForm();
  const set = (id, v) => { const el = $(id); if (el) el.value = v == null ? "" : v; };
  set("f_mgmtNo", f.mgmtNo);
  set("f_acqDate", f.acqDate);
  set("f_status", f.status);
  set("f_name", f.name);
  set("f_spec", f.spec);
  set("f_category", f.category);
  set("f_location", f.location);
  set("f_qty", f.qty);
  set("f_unit", f.unit);
  set("f_unitPrice", f.unitPrice ? fmtNum(f.unitPrice) : "0");
  set("f_amount", fmtNum(toNum(f.qty) * toNum(f.unitPrice)));
  set("f_note", f.note);
  set("f_created", f.id ? stamp(f.createdAt) : "");
  const meta = $("f_meta");
  if (meta) {
    meta.textContent = f.id
      ? "문서ID " + f.id + "  |  최종수정 " + (stamp(f.updatedAt) || "-") + "  |  선택된 품목을 수정한 뒤 [저장]하십시오."
      : "신규 등록 대기  |  품명 입력 후 [저장]하십시오.";
  }
}

function bindFormEvents() {
  ["f_qty", "f_unitPrice"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener("input", () => {
      const qty = toNum($("f_qty").value);
      const price = toNum($("f_unitPrice").value);
      $("f_amount").value = fmtNum(qty * price);
    });
    el.addEventListener("blur", () => {
      if (id === "f_unitPrice") $("f_unitPrice").value = fmtNum(toNum($("f_unitPrice").value));
      if (id === "f_qty") $("f_qty").value = toNum($("f_qty").value) || 1;
    });
  });
}

function readForm() {
  const f = state.form || {};
  const qty = Math.max(1, Math.round(toNum($("f_qty").value) || 1));
  const unitPrice = Math.max(0, Math.round(toNum($("f_unitPrice").value)));
  return {
    id: f.id || null,
    mgmtNo: ($("f_mgmtNo").value || "").trim(),
    acqDate: $("f_acqDate").value || "",
    status: $("f_status").value,
    name: ($("f_name").value || "").trim(),
    spec: ($("f_spec").value || "").trim(),
    category: $("f_category").value,
    location: $("f_location").value,
    qty: qty,
    unit: $("f_unit").value,
    unitPrice: unitPrice,
    amount: qty * unitPrice,
    note: ($("f_note").value || "").trim(),
    disposeDate: f.disposeDate || "",
    disposeReason: f.disposeReason || "",
    createdAt: f.createdAt || null,
    updatedAt: f.updatedAt || null
  };
}

/* ---- 장소별조회 ---- */
function renderPlace(cfg) {
  const base = yearFilter(currentRows());
  const map = new Map();
  base.forEach((a) => {
    const key = a.location || "미지정";
    const amt = toNum(a.qty) * toNum(a.unitPrice);
    const cur = map.get(key) || { loc: key, cnt: 0, qty: 0, amt: 0, top: "", topAmt: -1 };
    cur.cnt += 1;
    cur.qty += toNum(a.qty);
    cur.amt += amt;
    if (amt > cur.topAmt) { cur.topAmt = amt; cur.top = a.name || ""; }
    map.set(key, cur);
  });
  const summary = Array.from(map.values()).sort((a, b) => b.amt - a.amt);
  const total = summary.reduce((s, r) => ({ cnt: s.cnt + r.cnt, qty: s.qty + r.qty, amt: s.amt + r.amt }), { cnt: 0, qty: 0, amt: 0 });

  const rows = sortRows(state.placeFilter ? base.filter((a) => (a.location || "미지정") === state.placeFilter) : base, state.sort.key, state.sort.dir);

  const sumHtml = '<table class="summary-tbl"><colgroup><col style="width:120px"><col><col style="width:70px"><col style="width:70px"><col style="width:120px"><col style="width:64px"></colgroup>' +
    "<thead><tr><th>보관장소</th><th>대표 품목</th><th>건수</th><th>수량</th><th>금액</th><th>비율</th></tr></thead><tbody>" +
    summary.map((r) =>
      '<tr data-place="' + esc(r.loc) + '" class="' + (state.placeFilter === r.loc ? "on" : "") + '">' +
      "<td>" + esc(r.loc) + "</td><td>" + esc(r.top) + "</td>" +
      '<td class="num">' + fmtNum(r.cnt) + '</td><td class="num">' + fmtNum(r.qty) + '</td><td class="num">' + fmtNum(r.amt) + "</td>" +
      '<td class="num">' + (total.amt ? ((r.amt / total.amt) * 100).toFixed(1) : "0.0") + "%</td></tr>"
    ).join("") +
    '<tr class="total"><td>합 계</td><td>-</td><td class="num">' + fmtNum(total.cnt) + '</td><td class="num">' + fmtNum(total.qty) + '</td><td class="num">' + fmtNum(total.amt) + '</td><td class="num">100.0%</td></tr>' +
    "</tbody></table>";

  $("content").innerHTML = headHtml(cfg) +
    '<div class="body-scroll"><div class="summary-wrap"><div class="sub-title-bar">보관장소별 현황 <span class="cnt">(' + summary.length + "개 장소)</span>" +
    '<span class="right">장소를 선택하면 아래 목록이 조회됩니다.' + (state.placeFilter ? ' <button type="button" data-act="clearplace" style="height:16px;padding:0 5px;border:1px solid #a4adb8;background:#f7f8fa;font-size:9.5px">전체보기</button>' : "") + "</span></div>" +
    sumHtml + "</div>" +
    '<div class="grid-wrap">' + gridHeadHtml(cfg, rows, (state.placeFilter ? state.placeFilter + " · " : "") + rows.length + "건") +
    '<div class="grid-scroll"><div id="gridHost">' + gridHtml(cfg, rows) + "</div></div></div></div>";
  $("gridHost").innerHTML = gridHtml(cfg, rows);
}

/* ---- 취득/변동 ---- */
function eventRows() {
  const out = [];
  yearFilter(state.assets).forEach((a) => {
    const hist = Array.isArray(a.history) ? a.history : [];
    if (!hist.length) {
      out.push({ id: a.id, mgmtNo: a.mgmtNo, name: a.name, type: "취득", at: a.acqDate, from: "", to: a.status, memo: "최초 등록", by: "-" });
    }
    hist.forEach((h) => out.push({ id: a.id, mgmtNo: a.mgmtNo, name: a.name, type: h.type || "변동", at: h.at, from: h.from || "", to: h.to || "", memo: h.memo || "", by: h.by || "-" }));
  });
  const s = state.search.trim().toLowerCase();
  return out
    .filter((r) => (state.histType === "all" ? true : r.type === state.histType))
    .filter((r) => (!state.histFrom || String(r.at || "").slice(0, 10) >= state.histFrom) && (!state.histTo || String(r.at || "").slice(0, 10) <= state.histTo))
    .filter((r) => !s || [r.mgmtNo, r.name, r.memo].some((v) => String(v || "").toLowerCase().indexOf(s) >= 0))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}

function renderHistory(cfg) {
  const rows = eventRows();
  const head = '<div class="grid-head"><span class="grid-title">' + esc(cfg.gridTitle) + "</span>" +
    '<span class="grid-info">' + rows.length + "건</span>" +
    '<span class="right"><button type="button" data-act="print">인쇄</button></span></div>';

  const body = rows.length
    ? rows.map((r) =>
        '<tr><td class="ctr">' + esc(stampShort(r.at)) + "</td>" +
        '<td class="ctr"><span class="badge ' + (r.type === "취득" ? "s-보관중" : "s-수리중") + '">' + esc(r.type) + "</span></td>" +
        "<td>" + esc(r.mgmtNo) + "</td><td>" + esc(r.name) + "</td>" +
        '<td class="ctr">' + esc(r.from || "-") + '</td><td class="ctr">' + esc(r.to || "-") + "</td>" +
        "<td>" + esc(r.memo || "") + "</td><td>" + esc(r.by) + "</td></tr>"
      ).join("")
    : '<tr><td colspan="8"><div class="grid-empty">조회 결과가 없습니다. (변동 내역은 품목 상태 변경 시 자동 기록됩니다)</div></td></tr>';

  $("content").innerHTML = headHtml(cfg) +
    '<div class="body-scroll"><div class="panel">' +
    '<span class="plabel">조회기간</span>' +
    '<input type="date" id="hFrom" value="' + esc(state.histFrom) + '"> ~ <input type="date" id="hTo" value="' + esc(state.histTo) + '">' +
    '<span class="plabel" style="margin-left:8px">구분</span>' +
    '<select id="hType" style="height:19px;border:1px solid #a4adb8;font-size:10.5px">' +
    ["all:전체", "취득:취득", "변동:변동"].map((o) => { const [v, t] = o.split(":"); return '<option value="' + v + '"' + (state.histType === v ? " selected" : "") + ">" + t + "</option>"; }).join("") +
    "</select>" +
    '<span class="sp"></span><button type="button" data-act="hfilter">조회</button>' +
    '<button type="button" data-act="hreset">초기화</button></div>' +
    '<div class="grid-wrap">' + head +
    '<div class="grid-scroll"><table class="grid-tbl"><colgroup><col style="width:110px"><col style="width:60px"><col style="width:116px"><col style="width:190px"><col style="width:70px"><col style="width:70px"><col><col style="width:150px"></colgroup>' +
    "<thead><tr><th>일시</th><th>구분</th><th>관리번호</th><th>품명</th><th>변경전</th><th>변경후</th><th>사유/비고</th><th>처리자</th></tr></thead>" +
    "<tbody>" + body + "</tbody></table></div></div></div>";
}

/* ---- 폐기관리 ---- */
function renderDispose(cfg) {
  const base = yearFilter(currentRows());
  const rows = sortRows(state.disposeMode === "disposed" ? base.filter((a) => a.status === "폐기") : base, state.sort.key, state.sort.dir);
  const sel = state.assets.find((a) => a.id === state.selectedId) || null;

  $("content").innerHTML = headHtml(cfg) +
    '<div class="body-scroll"><div class="panel">' +
    '<span class="plabel">조회구분</span>' +
    '<select id="dMode" style="height:19px;border:1px solid #a4adb8;font-size:10.5px">' +
    '<option value="all"' + (state.disposeMode === "all" ? " selected" : "") + ">전체 물품</option>" +
    '<option value="disposed"' + (state.disposeMode === "disposed" ? " selected" : "") + ">폐기 물품만</option></select>" +
    '<span class="plabel" style="margin-left:10px">선택품목</span>' +
    '<span class="sel">' + (sel ? esc(sel.mgmtNo + " " + sel.name) : "선택 없음") + "</span>" +
    '<span class="plabel" style="margin-left:10px">폐기일자</span>' +
    '<input type="date" id="dDate" value="' + esc(sel ? (sel.disposeDate || today()) : today()) + '"' + (sel ? "" : " disabled") + ">" +
    '<span class="plabel">사유</span>' +
    '<input type="text" id="dReason" style="width:200px" maxlength="100" placeholder="예) 고장, 노후" value="' + esc(sel ? (sel.disposeReason || "") : "") + '"' + (sel ? "" : " disabled") + ">" +
    '<button type="button" data-act="dispose" class="primary"' + (sel ? "" : " disabled") + ">폐기 처리</button>" +
    '<button type="button" data-act="undispose"' + (sel && sel.status === "폐기" ? "" : " disabled") + ">폐기 취소</button>" +
    '<span class="sp"></span><button type="button" data-act="refresh">조회</button></div>' +
    '<div class="grid-wrap">' + gridHeadHtml(cfg, rows, (state.disposeMode === "disposed" ? "폐기 " : "") + rows.length + "건") +
    '<div class="grid-scroll"><div id="gridHost">' + gridHtml(cfg, rows) + "</div></div></div></div>";
  $("gridHost").innerHTML = gridHtml(cfg, rows);
}

/* ---------------- 동작 ---------------- */
function openScreen(key) {
  if (!SCREENS[key]) return;
  state.screen = key;
  if (state.tabs.indexOf(key) < 0) state.tabs.push(key);
  if (key === "assets" || key === "item") {
    if (key === "item") state.selectedId = null;
    state.form = key === "item" ? blankForm() : (state.selectedId ? state.assets.find((a) => a.id === state.selectedId) || blankForm() : blankForm());
  }
  render();
  status(SCREENS[key].title + " 화면을 열었습니다.");
  const sc = document.querySelector(".content");
  if (sc) sc.scrollTop = 0;
}

function rerenderGrid() {
  const cfg = SCREENS[state.screen];
  if (cfg.mode === "ledger") {
    const rows = sortRows(yearFilter(currentRows()), state.sort.key, state.sort.dir);
    if (state.screen === "item") rows.sort((a, b) => String(b.acqDate || "").localeCompare(String(a.acqDate || "")));
    const host = $("gridHost");
    if (host) host.innerHTML = gridHtml(cfg, rows);
    const info = document.querySelector(".grid-head .grid-info");
    if (info) info.textContent = rows.length + "건" + (state.search ? " / 검색어 '" + state.search + "'" : "") + (COLS[state.sort.key] ? " · 정렬: " + COLS[state.sort.key].label : "");
  } else if (cfg.mode === "place") {
    renderPlace(cfg);
  } else if (cfg.mode === "dispose") {
    renderDispose(cfg);
  } else if (cfg.mode === "history") {
    renderHistory(cfg);
  }
}

async function actRefresh() {
  status("서버에서 다시 조회하는 중입니다...");
  if (unsubAssets) { unsubAssets(); unsubAssets = null; }
  startData();
}

function actNew() {
  state.selectedId = null;
  state.checked.clear();
  state.form = blankForm();
  render();
  const el = $("f_name");
  if (el) el.focus();
  status("신규 등록 모드입니다. 품명을 입력하십시오.");
}

async function actDelete() {
  const ids = state.checked.size ? Array.from(state.checked) : (state.selectedId ? [state.selectedId] : []);
  if (!ids.length) {
    await showModal({ title: "삭제", message: "삭제할 물품을 선택하십시오.<br>행의 체크박스를 선택하거나 목록에서 행을 클릭하십시오." });
    return;
  }
  const names = ids.map((id) => (state.assets.find((a) => a.id === id) || {}).name || id).slice(0, 3).join(", ");
  const ok = await showModal({
    title: "물품 삭제",
    message: "선택한 <b>" + ids.length + "건</b>을 삭제하시겠습니까?<br><span style='color:#8a2f22'>삭제한 자료는 복구할 수 없습니다.</span>",
    sub: names + (ids.length > 3 ? " 외 " + (ids.length - 3) + "건" : ""),
    buttons: [{ label: "취소", value: false }, { label: "삭제", value: true, primary: true }]
  });
  if (!ok) return;
  try {
    status("삭제 중입니다...");
    await data.deleteAssets(ids);
    state.checked.clear();
    if (ids.indexOf(state.selectedId) >= 0) { state.selectedId = null; state.form = blankForm(); }
    status(ids.length + "건을 삭제했습니다.");
  } catch (err) {
    await showModal({ title: "삭제 실패", message: esc(data.errorText(err)) });
  }
}

async function actSave() {
  const f = readForm();
  if (!f.name) {
    await showModal({ title: "입력 확인", message: "품명은 필수 입력 항목입니다." });
    if ($("f_name")) $("f_name").focus();
    return;
  }
  if (!f.acqDate) {
    await showModal({ title: "입력 확인", message: "취득일자를 입력하십시오." });
    if ($("f_acqDate")) $("f_acqDate").focus();
    return;
  }
  if (!f.mgmtNo) f.mgmtNo = nextMgmtNo();
  const dup = state.assets.find((a) => a.mgmtNo === f.mgmtNo && a.id !== f.id);
  if (dup) {
    const useNext = await showModal({
      title: "관리번호 중복",
      message: "관리번호 <b>" + esc(f.mgmtNo) + "</b>은(는) 이미 사용 중입니다.",
      sub: "다음 번호를 사용할 수 있습니다: " + esc(nextMgmtNo()),
      buttons: [{ label: "취소", value: false }, { label: "새 번호 사용", value: true, primary: true }]
    });
    if (!useNext) return;
    f.mgmtNo = nextMgmtNo();
    $("f_mgmtNo").value = f.mgmtNo;
  }
  if (state.busy) return;
  state.busy = true;
  try {
    status("저장 중입니다...");
    const id = await data.saveAsset(f);
    state.selectedId = id;
    state.form = { ...f, id };
    const saved = state.assets.find((a) => a.id === id);
    if (saved) {
      state.form.createdAt = saved.createdAt || state.form.createdAt;
    }
    const y = String(f.acqDate || "").slice(0, 4);
    if (y && state.year !== "all" && y !== state.year) {
      state.year = y;
      if ($("yearSel")) $("yearSel").value = y;
    }
    render();
    status("저장되었습니다. (" + f.mgmtNo + " " + f.name + ")");
  } catch (err) {
    await showModal({ title: "저장 실패", message: esc(data.errorText(err)) });
  } finally {
    state.busy = false;
  }
}

async function actPrint() {
  window.print();
}

function exportJson() {
  if (!state.assets.length) {
    showModal({ title: "JSON 내보내기", message: "내보낼 자료가 없습니다." });
    return;
  }
  const payload = {
    app: "J-재물관리",
    version: 1,
    exportedAt: new Date().toISOString(),
    count: state.assets.length,
    assets: state.assets.map((a) => ({
      mgmtNo: a.mgmtNo, acqDate: a.acqDate, status: a.status, name: a.name, spec: a.spec,
      category: a.category, location: a.location, qty: a.qty, unit: a.unit,
      unitPrice: a.unitPrice, note: a.note, disposeDate: a.disposeDate || "",
      disposeReason: a.disposeReason || "", history: a.history || []
    }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const d = new Date();
  a.href = url;
  a.download = "재물관리_백업_" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  status(state.assets.length + "건을 JSON으로 내보냈습니다.");
}

function pickImportFile() {
  const el = $("jsonFileSide");
  el.value = "";
  el.click();
}

async function handleImportFile(file) {
  if (!file) return;
  let text = "";
  try {
    text = await file.text();
  } catch (err) {
    await showModal({ title: "가져오기 실패", message: "파일을 읽을 수 없습니다." });
    return;
  }
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    await showModal({ title: "가져오기 실패", message: "JSON 형식이 올바르지 않습니다.<br><span class='sub'>" + esc(err.message) + "</span>" });
    return;
  }
  const arr = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.assets) ? parsed.assets : null);
  if (!arr || !arr.length) {
    await showModal({ title: "가져오기 실패", message: "가져올 물품 자료가 없습니다." });
    return;
  }
  const rows = arr.map((r) => ({
    mgmtNo: String(r.mgmtNo || "").trim(),
    acqDate: String(r.acqDate || "").slice(0, 10),
    status: STATUSES.indexOf(r.status) >= 0 ? r.status : "사용중",
    name: String(r.name || "").trim(),
    spec: String(r.spec || "").trim(),
    category: CATEGORIES.indexOf(r.category) >= 0 ? r.category : "기타",
    location: LOCATIONS.indexOf(r.location) >= 0 ? r.location : "기타",
    qty: Math.max(1, Math.round(toNum(r.qty) || 1)),
    unit: String(r.unit || "EA").trim(),
    unitPrice: Math.max(0, Math.round(toNum(r.unitPrice))),
    amount: Math.round(toNum(r.qty) || 1) * Math.max(0, Math.round(toNum(r.unitPrice))),
    note: String(r.note || "").trim(),
    disposeDate: String(r.disposeDate || "").slice(0, 10),
    disposeReason: String(r.disposeReason || "").trim(),
    history: Array.isArray(r.history) ? r.history.slice(0, 200) : []
  })).filter((r) => r.name);

  if (!rows.length) {
    await showModal({ title: "가져오기 실패", message: "품명이 있는 자료가 없습니다." });
    return;
  }
  const mode = await showModal({
    title: "JSON 가져오기",
    message: "파일에서 <b>" + rows.length + "건</b>을 찾았습니다.<br>기존 자료(" + state.assets.length + "건)와 어떻게 처리할까요?",
    sub: "현재 파일: " + esc(file.name),
    buttons: [{ label: "취소", value: null }, { label: "기존 유지 + 추가", value: "merge" }, { label: "전체 교체", value: "replace", primary: true }]
  });
  if (!mode) return;
  $("loadingVeil").hidden = false;
  try {
    await data.importAssets(rows, mode);
    status(rows.length + "건을 가져왔습니다. (" + (mode === "replace" ? "전체 교체" : "기존 자료 유지") + ")");
  } catch (err) {
    await showModal({ title: "가져오기 실패", message: esc(data.errorText(err)) });
  } finally {
    $("loadingVeil").hidden = true;
  }
}

async function actDispose(undo) {
  const a = state.assets.find((x) => x.id === state.selectedId);
  if (!a) {
    await showModal({ title: "폐기관리", message: "목록에서 물품을 먼저 선택하십시오." });
    return;
  }
  try {
    if (undo) {
      const ok = await showModal({ title: "폐기 취소", message: "<b>" + esc(a.name) + "</b>의 폐기를 취소하고 [보관중]으로 되돌리시겠습니까?", buttons: [{ label: "취소", value: false }, { label: "확인", value: true, primary: true }] });
      if (!ok) return;
      await data.changeStatus(a.id, a.status, "보관중", "폐기 취소", { disposeDate: "", disposeReason: "" });
      status("폐기를 취소했습니다.");
      return;
    }
    const dDate = $("dDate") ? $("dDate").value : today();
    const reason = $("dReason") ? $("dReason").value.trim() : "";
    if (!dDate) {
      await showModal({ title: "입력 확인", message: "폐기일자를 입력하십시오." });
      return;
    }
    const ok = await showModal({
      title: "폐기 처리",
      message: "<b>" + esc(a.name) + "</b> (" + esc(a.mgmtNo) + ")을(를) 폐기 처리하시겠습니까?",
      sub: "폐기일자 " + esc(dDate) + (reason ? " · 사유 " + esc(reason) : ""),
      buttons: [{ label: "취소", value: false }, { label: "폐기", value: true, primary: true }]
    });
    if (!ok) return;
    await data.changeStatus(a.id, a.status, "폐기", reason || "폐기", { disposeDate: dDate, disposeReason: reason });
    status("폐기 처리되었습니다. (" + a.mgmtNo + ")");
  } catch (err) {
    await showModal({ title: "처리 실패", message: esc(data.errorText(err)) });
  }
}

/* ---------------- 이벤트 바인딩 ---------------- */
function bindGlobal() {
  if (bound) return;
  bound = true;

  $("googleLoginBtn").addEventListener("click", async () => {
    const btn = $("googleLoginBtn");
    btn.disabled = true;
    btn.textContent = "로그인 진행 중...";
    loginMessage("Google 로그인 창을 여는 중입니다...", false);
    try {
      await data.signIn();
    } catch (err) {
      loginMessage(esc(data.errorText(err)), true);
      btn.disabled = false;
      btn.textContent = "Google 계정으로 로그인";
    }
  });

  $("logoutBtn").addEventListener("click", async () => {
    const ok = await showModal({ title: "로그아웃", message: "로그아웃하시겠습니까?", buttons: [{ label: "취소", value: false }, { label: "로그아웃", value: true, primary: true }] });
    if (ok) { await data.signOutUser(); status("로그아웃되었습니다."); }
  });

  document.querySelectorAll(".lnb-tabs button").forEach((b) => {
    b.addEventListener("click", () => { state.lnbTab = b.dataset.lnbtab; renderLnb(); });
  });

  $("lnbBody").addEventListener("click", (e) => {
    const tog = e.target.closest("[data-toggle]");
    if (tog) {
      const k = tog.dataset.toggle;
      if (state.collapsed.has(k)) state.collapsed.delete(k);
      else state.collapsed.add(k);
      renderLnb();
      return;
    }
    const todo = e.target.closest("[data-todo]");
    if (todo) {
      showModal({ title: esc(todo.dataset.todo), message: "본 화면은 재물관리 업무 범위 밖의 메뉴로,<br>현재 버전에서는 제공하지 않습니다." });
      return;
    }
    const item = e.target.closest("[data-screen]");
    if (item) openScreen(item.dataset.screen);
  });

  $("gnb").addEventListener("click", (e) => {
    const b = e.target.closest("[data-screen]");
    if (b) openScreen(b.dataset.screen);
  });

  $("mdiTabs").addEventListener("click", (e) => {
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      e.stopPropagation();
      const k = closeBtn.dataset.close;
      const idx = state.tabs.indexOf(k);
      state.tabs = state.tabs.filter((t) => t !== k);
      if (!state.tabs.length) state.tabs = ["assets"];
      if (state.screen === k) state.screen = state.tabs[Math.max(0, idx - 1)] || "assets";
      render();
      return;
    }
    const tab = e.target.closest("[data-tab]");
    if (tab) openScreen(tab.dataset.tab);
  });

  $("globalSearchBtn").addEventListener("click", () => {
    state.search = $("globalSearch").value.trim();
    rerenderGrid();
    status(state.search ? "'" + state.search + "' 검색 결과를 표시합니다." : "검색어를 지웠습니다.");
  });
  $("globalSearch").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("globalSearchBtn").click(); }
  });

  $("yearSel").addEventListener("change", () => {
    state.year = $("yearSel").value;
    rerenderGrid();
    status(state.year === "all" ? "전체 회계연도를 표시합니다." : state.year + "년 취득 자료를 표시합니다.");
  });

  $("jsonExportSide").addEventListener("click", exportJson);
  $("jsonImportSide").addEventListener("click", pickImportFile);
  $("jsonFileSide").addEventListener("change", (e) => handleImportFile(e.target.files && e.target.files[0]));

  $("helpBtn").addEventListener("click", () => {
    showModal({
      title: "도움말",
      message: "물품대장 사용 방법",
      sub: "1. [신규]를 누르고 품명·취득일자·수량·취득단가를 입력합니다.<br>2. [저장]하면 관리번호와 취득금액이 자동 반영됩니다.<br>3. 목록의 행을 클릭하면 상단 폼에 불러와 수정할 수 있습니다.<br>4. 체크박스로 여러 건을 선택해 [삭제]할 수 있습니다.<br>5. [JSON내보내기]로 백업하고 [JSON가져오기]로 복원합니다."
    });
  });
  $("calcBtn").addEventListener("click", () => {
    showModal({ title: "계산기", message: "취득금액은 <b>수량 × 취득단가</b>로 자동 계산되어 저장됩니다.", sub: "별도 계산기는 제공하지 않습니다." });
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    if (act === "refresh") actRefresh();
    else if (act === "new") actNew();
    else if (act === "delete") actDelete();
    else if (act === "save") actSave();
    else if (act === "print") actPrint();
    else if (act === "export") exportJson();
    else if (act === "import") pickImportFile();
    else if (act === "selectnone") { state.checked.clear(); rerenderGrid(); }
    else if (act === "clearplace") { state.placeFilter = null; renderPlace(SCREENS.place); }
    else if (act === "hfilter") {
      state.histFrom = $("hFrom").value; state.histTo = $("hTo").value; state.histType = $("hType").value;
      renderHistory(SCREENS.history);
    } else if (act === "hreset") {
      state.histFrom = ""; state.histTo = ""; state.histType = "all"; renderHistory(SCREENS.history);
    } else if (act === "dispose") actDispose(false);
    else if (act === "undispose") actDispose(true);
  });

  // 그리드 / 요약 상호작용
  $("content").addEventListener("click", (e) => {
    const chkAll = e.target.closest("[data-checkall]");
    if (chkAll) {
      const cfg = SCREENS[state.screen];
      const rows = state.screen === "place"
        ? sortRows(state.placeFilter ? yearFilter(currentRows()).filter((a) => (a.location || "미지정") === state.placeFilter) : yearFilter(currentRows()), state.sort.key, state.sort.dir)
        : state.screen === "dispose"
          ? sortRows(state.disposeMode === "disposed" ? yearFilter(currentRows()).filter((a) => a.status === "폐기") : yearFilter(currentRows()), state.sort.key, state.sort.dir)
          : sortRows(yearFilter(currentRows()), state.sort.key, state.sort.dir);
      if (chkAll.checked) rows.forEach((a) => state.checked.add(a.id));
      else state.checked.clear();
      rerenderGrid();
      return;
    }
    if (e.target.closest("[data-check]")) return;
    if (e.target.closest("[data-sortkey]")) {
      const key = e.target.closest("[data-sortkey]").dataset.sortkey;
      if (state.sort.key === key) state.sort.dir *= -1;
      else state.sort = { key, dir: 1 };
      rerenderGrid();
      return;
    }
    const placeRow = e.target.closest("[data-place]");
    if (placeRow) {
      state.placeFilter = placeRow.dataset.place;
      renderPlace(SCREENS.place);
      return;
    }
    const tr = e.target.closest("tr[data-id]");
    if (tr) selectAsset(tr.dataset.id);
  });

  $("content").addEventListener("change", (e) => {
    const c = e.target.closest("[data-check]");
    if (c) {
      if (c.checked) state.checked.add(c.dataset.check);
      else state.checked.delete(c.dataset.check);
      const tr = c.closest("tr");
      if (tr) tr.classList.toggle("on", c.checked || tr.dataset.id === state.selectedId);
      return;
    }
    if (e.target.id === "dMode") { state.disposeMode = e.target.value; renderDispose(SCREENS.dispose); }
  });
}

function selectAsset(id) {
  const a = state.assets.find((x) => x.id === id);
  if (!a) return;
  state.selectedId = id;
  const cfg = SCREENS[state.screen];
  if (cfg.mode === "ledger") {
    state.form = { ...a };
    fillForm();
    document.querySelectorAll("#gridHost tbody tr").forEach((tr) => tr.classList.toggle("on", tr.dataset.id === id));
    status("선택: " + (a.mgmtNo || "") + " " + (a.name || ""));
  } else if (cfg.mode === "dispose") {
    renderDispose(cfg);
    status("선택: " + (a.mgmtNo || "") + " " + (a.name || ""));
  } else {
    document.querySelectorAll("#gridHost tbody tr").forEach((tr) => tr.classList.toggle("on", tr.dataset.id === id));
    status("선택: " + (a.mgmtNo || "") + " " + (a.name || ""));
  }
  conn("ok", "정상 연결");
}

boot();
