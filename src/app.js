"use strict";

// The same single file runs on GitHub Pages and directly from disk.
const $ = (id) => document.getElementById(id);
const { date, books } = JSON.parse($("catalog").textContent);
const byId = new Map(books.map((book) => [book.id, book]));
const esc = (val) =>
  String(val ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
const join = (values) => esc(values.filter(Boolean).join(" · "));
const paths = {
  arrow: "M5 12h14m-6-6 6 6-6 6",
  external: "M5 19 19 5M6 5h13v13",
  bookmark: "M6 4Q6 3 7 3h10q1 0 1 1v17l-6-4-6 4z",
  done: "M4 12l5 5L20 6",
  x: "M6 6l12 12M6 18 18 6",
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const database = (book) => (book.id.startsWith("ZJU01") ? "中文库" : "西文库");
function catalogLink(book, detailed = false) {
  const base = book.id.slice(0, 5);
  const query = detailed
    ? "func=direct&local_base="
    : "func=item-global&doc_library=";
  return (
    "https://opac.zju.edu.cn/F/-?" +
    query +
    base +
    "&doc_number=" +
    book.id.slice(5)
  );
}

const zones = [
  "一楼中庭",
  "二楼B区",
  "二楼C区",
  "二楼D区",
  "二楼文化特藏室",
  "三楼B区",
  "三楼C区",
  "三楼D区",
  "工具书架",
  "未定位",
];
const zoneOrder = (zone) =>
  zones.includes(zone) ? zones.indexOf(zone) : zones.length - 1;
const compare = new Intl.Collator("zh-CN", {
  numeric: true,
  sensitivity: "base",
}).compare;
const position = (copy) =>
  copy.shelf
    ? `${copy.zone} ${copy.shelf} 第 ${copy.column} 列 第 ${copy.level} 层`
    : copy.zone;
function compareRows({ copy: a }, { copy: b }) {
  return (
    zoneOrder(a.zone) - zoneOrder(b.zone) ||
    compare(a.zone, b.zone) ||
    compare(a.shelf, b.shelf) ||
    a.column - b.column ||
    a.level - b.level ||
    a.rank - b.rank ||
    compare(a.call, b.call) ||
    compare(a.volume, b.volume)
  );
}
const normalize = (text) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
// Count and display copies, but keep just one reading mark per bibliographic record.
const all = books
  .flatMap((book) =>
    book.copies.map((copy, index) => ({
      book,
      copy,
      id: book.id + "_" + index,
      haystack: normalize(
        [
          book.title,
          book.author,
          book.keywords,
          book.topic,
          book.alt,
          book.isbn,
          book.id,
          book.publisher,
          book.year,
          copy.call,
          copy.volume,
          position(copy),
        ].join(" "),
      ),
    })),
  )
  .sort(compareRows);

const storageKey = "haining-photo-shelf:marks:v1";
const readingStates = ["想读", "读过"];
let marks = new Map(),
  saveOK = true;
function readMarks(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Invalid backup");
  return Object.entries(input).filter(
    ([id, value]) => byId.has(id) && readingStates.includes(value),
  );
}
try {
  marks = new Map(
    readMarks(JSON.parse(localStorage.getItem(storageKey) ?? "{}")),
  );
} catch {
  saveOK = false;
}
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(marks)));
    saveOK = true;
  } catch {
    saveOK = false;
  }
}
const reading = (book) => marks.get(book.id) ?? "未标记";
let mode = "摄影",
  locationFilter = "",
  openId = "",
  rows = [],
  timer;
function notify(text) {
  $("toast").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").textContent = ""), 2200);
}

function renderTabs() {
  const tabs = [
    ["摄影", "摄影书"],
    ["延伸", "延伸阅读"],
    ["我的", "我的书单"],
  ];
  $("tabs").innerHTML = tabs
    .map(([key, label]) => {
      const count =
        key === "我的"
          ? marks.size
          : books.filter((b) => b.category === key).length;
      return `<button data-tab="${key}" aria-pressed="${mode === key}">${label}<small>${count}</small></button>`;
    })
    .join("");
}
function options(values, first) {
  return (
    `<option value="">${first}</option>` +
    values.map((s) => `<option>${esc(s)}</option>`).join("")
  );
}
function filteredRows() {
  const words = $("q").value.split(/\s+/).map(normalize).filter(Boolean);
  const topic = $("topic").value,
    lang = $("lang").value,
    state = $("state").value;
  return all.filter(({ book, copy, haystack }) => {
    if (mode === "我的" ? !marks.has(book.id) : book.category !== mode)
      return false;
    if ((topic && topic !== book.topic) || (lang && lang !== database(book)))
      return false;
    if (state && state !== copy.status && state !== reading(book)) return false;
    return words.every((word) => haystack.includes(word));
  });
}
const rackKey = (copy) => copy.zone + "|" + copy.shelf;
const matchesLocation = ({ copy }) =>
  !locationFilter ||
  locationFilter === copy.zone ||
  locationFilter === rackKey(copy);
function renderIndex(candidates) {
  // Compute counts before applying the location filter so other aisles remain reachable.
  const index = new Map();
  for (const { copy } of candidates) {
    if (!index.has(copy.zone)) index.set(copy.zone, new Map());
    const counts = index.get(copy.zone);
    counts.set(copy.shelf, (counts.get(copy.shelf) || 0) + 1);
  }
  const locationButton = (key, label, count) => {
    const style =
      locationFilter === key
        ? "active"
        : locationFilter.startsWith(key + "|")
          ? "major"
          : "";
    return `<button class="index ${style}" data-place="${esc(key)}">${esc(label)}<small>${count}</small></button>`;
  };
  const option = (key, label) =>
    `<option value="${esc(key)}">${esc(label)}</option>`;
  let html = locationButton("", "全部位置", candidates.length),
    select = option("", "全部位置");
  for (const [zone, racks] of index) {
    const n = [...racks.values()].reduce((sum, k) => sum + k, 0);
    html += locationButton(zone, zone, n);
    select += option(zone, zone + " · " + n);
    let chips = "";
    for (const [shelf, count] of racks) {
      if (!shelf) continue;
      const key = zone + "|" + shelf;
      chips += `<button data-place="${esc(key)}" class="${key === locationFilter ? "active" : ""}" title="${count} 册">${esc(shelf)}</button>`;
      select += option(key, shelf + " · " + zone);
    }
    if (chips) html += '<div class="chips">' + chips + "</div>";
  }
  if (locationFilter && !candidates.some(matchesLocation)) {
    select += option(locationFilter, locationFilter.split("|").pop() + " · 0");
    html += '<p class="sub">该位置暂无结果，可选其他位置。</p>';
  }
  const shortcut = (kind) =>
    mode === "摄影" && !locationFilter && index.get("三楼D区")?.has("33B")
      ? `<button data-place="三楼D区|33B" class="${kind}"><span class="shortcut"><strong>33B</strong><small>三楼 D 区末架</small>${icon("arrow")}</span></button>`
      : "";
  const scroll = $("rail").scrollTop;
  $("rail").innerHTML =
    shortcut("jump") + html + '<p class="sub">数字为册数，含复本和分卷。</p>';
  $("rail").scrollTop = scroll;
  $("quick").innerHTML = shortcut("smjump");
  $("zone").innerHTML = select;
  $("zone").value = locationFilter;
}
function details(book) {
  const metadata = [
    database(book),
    book.publisher,
    book.isbn ? "ISBN " + book.isbn : "",
    book.source,
    book.alt,
  ];
  const copies = book.copies
    .map(
      (c) =>
        `<div>${join([position(c), c.call, c.volume ? "卷册 " + c.volume : "", c.collection, c.status, c.note])}</div>`,
    )
    .join("");
  const actions = readingStates
    .map((state) => {
      const label =
        reading(book) === state
          ? "取消" + state
          : state === "想读"
            ? "加入想读"
            : "标为读过";
      return `<button class="btn" data-mark="${state}">${label}</button>`;
    })
    .join("");
  return `<div class="expanded"><div>${join([book.topic, book.keywords])}</div><div>${join(metadata)}</div>${copies}
  <div class="flex"><a rel="noopener" href="${esc(catalogLink(book, true))}" target="_blank">详细书目 ${icon("external")}</a>${actions}</div></div>`;
}
function rowHtml({ book, copy, id }) {
  const mark = reading(book),
    done = mark === "读过",
    open = id === openId;
  const titleClass = /^[A-Za-zÀ-ž]/.test(book.title) ? "en" : "";
  const volume = copy.volume
    ? ` <span class="ref">〔${esc(copy.volume)}〕</span>`
    : "";
  const label = mark === "未标记" ? "加入想读" : "取消" + mark;
  const style = done ? "done" : mark === "想读" ? "saved" : "";
  const meta = join([book.author, book.year]);
  return `<article class="row ${open ? "open" : ""}" id="${id}" data-book="${book.id}">
    <div class="first">
    <button class="tit ${titleClass}" aria-expanded="${open}" data-open>${esc(book.title)}${volume}</button>
    <div class="meta">${meta}${meta ? "　" : ""}<span class="tag">${esc(book.keywords || book.topic)}</span></div></div>
    <div class="shelf">${esc(copy.call || "索书号待查")}${copy.note ? '<div class="minor">位置待复核</div>' : ""}</div>
    <div class="state"><span class="status ${copy.status === "在架" ? "" : "other"}" title="${date} 馆藏快照">${esc(copy.status)}</span>
    <a href="${esc(catalogLink(book))}" target="_blank" rel="noopener">查馆藏 ${icon("external")}</a></div>
    <button class="mark ${style}" data-mark="${done ? "读过" : "想读"}" aria-label="${label}　${esc(book.title)}" title="${label}">${icon(done ? "done" : "bookmark")}</button>
    ${open ? details(book) : ""}
  </article>`;
}
function listHtml() {
  if (!rows.length) {
    const empty = mode === "我的" && !marks.size;
    return `<div class="empty"><h2>${empty ? "还没有收藏" : "没找到匹配的书"}</h2><p>${empty ? "点书名旁的书签，留到下次再看。" : "试试缩短关键词，或者换个位置。"}</p>
      <button class="btn" data-tab="${empty ? "摄影" : mode}">${empty ? "去选摄影书" : "清空筛选"}</button></div>`;
  }
  const groups = new Map();
  for (const row of rows) {
    const key = position(row.copy);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  let html = "";
  for (const group of groups.values()) {
    const { zone, shelf, column, level } = group[0].copy;
    const rack = shelf
      ? `<strong>${esc(shelf)}</strong><span>第 ${esc(column)} 列 · 第 ${esc(level)} 层</span>`
      : "";
    html += `<section><h3 class="group">${esc(zone)}${rack}<small>${group.length} 册</small></h3>${group.map(rowHtml).join("")}</section>`;
  }
  return html;
}
function render() {
  renderTabs();
  const candidates = filteredRows();
  rows = candidates.filter(matchesLocation);
  renderIndex(candidates);
  const count = new Set(rows.map((row) => row.book.id)).size;
  const title = locationFilter
    ? locationFilter.replace("|", " · ")
    : { 摄影: "按楼层找摄影书", 延伸: "延伸阅读", 我的: "我的书单" }[mode];
  const hint =
    mode === "延伸"
      ? "包含电影摄影、全息成像、图像处理和跨领域图册。"
      : mode === "我的"
        ? "同一书目的复本和分卷共享阅读标记。"
        : "点书名看详情，点书签加入想读。";
  const warning = saveOK
    ? ""
    : '<p class="fallback">浏览器未能保存记录，离开前请备份。</p>';
  $("summary").innerHTML =
    `<div><h2>${esc(title)}</h2><p class="hint">${hint} ${date} 记录，出发前请查馆藏。</p>${warning}</div>
    <small>${count} 条书目 · ${rows.length} 册</small>`;
  $("shuffle").disabled = $("export").disabled = !rows.length;
  $("list").innerHTML = listHtml();
}
function start() {
  window.scrollTo(0, 0);
}
function applyLocation(key) {
  locationFilter = key;
  // Only share a shelf code. Never put searches or personal filters in URLs.
  const shelf = mode === "摄影" ? key.split("|")[1] : "";
  const hash = shelf ? "#" + shelf : "";
  if (location.protocol !== "file:" && location.hash !== hash) {
    history.replaceState(null, "", location.pathname + location.search + hash);
  }
  openId = "";
  render();
  start();
}
function go(next, key = "") {
  mode = next;
  $("rail").scrollTop = 0;
  $("q").value = $("lang").value = "";
  const topics = books
    .filter((book) => mode === "我的" || mode === book.category)
    .map((b) => b.topic);
  $("topic").innerHTML = options(
    [...new Set(topics)].filter(Boolean).sort(compare),
    "全部主题",
  );
  const states = [...new Set(all.map((r) => r.copy.status)), ...readingStates];
  if (mode !== "我的") states.push("未标记");
  $("state").innerHTML = options(states, "全部状态");
  applyLocation(key);
}
function expand(id) {
  const previous = openId;
  openId = previous === id ? "" : id;
  for (const row of rows) {
    if (row.id === previous || row.id === id)
      $(row.id).outerHTML = rowHtml(row);
  }
  $(id).querySelector("[data-open]").focus({ preventScroll: true });
}
function toggleMark(article, state) {
  const id = article.dataset.book;
  const remove = marks.get(id) === state;
  if (remove) marks.delete(id);
  else marks.set(id, state);
  persist();
  const offset = article.getBoundingClientRect().top;
  const keyboard = article.contains(document.activeElement);
  render();
  const updated = $(article.id);
  if (updated) {
    window.scrollBy(0, updated.getBoundingClientRect().top - offset);
    if (keyboard)
      updated
        .querySelector(`[data-mark="${state}"]`)
        .focus({ preventScroll: true });
  }
  notify(
    (remove ? "已取消" : "已标记为") + state + (saveOK ? "" : "，仅本次有效"),
  );
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset,
    article = button.closest("article");
  if (data.tab) go(data.tab);
  if (data.place !== undefined) applyLocation(data.place);
  if (data.mark) toggleMark(article, data.mark);
  if (data.open !== undefined) expand(article.id);
});
for (const id of ["q", "lang", "topic", "state", "zone"]) {
  $(id).addEventListener(id === "q" ? "input" : "change", () =>
    applyLocation(id === "zone" ? $("zone").value : locationFilter),
  );
}
$("reset").onclick = () => go(mode);
$("top").onclick = start;
$("shuffle").onclick = () => {
  // Multivolume works should not be more likely to be selected.
  const unique = [...new Map(rows.map((row) => [row.book.id, row])).values()];
  let pool = unique.filter((r) => reading(r.book) !== "读过");
  if (!pool.length) pool = unique;
  if (pool.length > 1)
    pool = pool.filter((row) => !openId.startsWith(row.book.id + "_"));
  if (!pool.length) return;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  if (openId !== chosen.id) expand(chosen.id);
  const target = $(chosen.id);
  target.scrollIntoView({ block: "center" });
  target.classList.remove("jumped");
  requestAnimationFrame(() => target.classList.add("jumped"));
};

function download(filename, type, content) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function csvField(value) {
  const text = String(value ?? "").replace(/^\s*[=+@-]/u, "'$&");
  return '"' + text.replace(/"/g, '""') + '"';
}
$("export").onclick = () => {
  const header = [
    "书名",
    "作者或主要责任者",
    "年份",
    "位置",
    "索书号",
    "卷册",
    "馆藏状态 " + date,
    "主题",
    "关键词",
    "阅读状态",
    "书目库",
    "ISBN",
    "浙大馆藏",
    "馆藏书目号",
    "来源",
  ];
  const values = rows.map(({ book, copy }) => [
    book.title,
    book.author,
    book.year,
    position(copy),
    copy.call,
    copy.volume,
    copy.status,
    book.topic,
    book.keywords,
    reading(book),
    database(book),
    book.isbn,
    catalogLink(book),
    book.id,
    book.source,
  ]);
  const csv = [header, ...values]
    .map((line) => line.map(csvField).join(","))
    .join("\r\n");
  download("海宁馆-" + mode + ".csv", "text/csv;charset=utf-8", "\ufeff" + csv);
};
$("help").onclick = () => {
  $("result").textContent = "";
  $("info").showModal();
};
const closeButton = $("info").querySelector(".x");
closeButton.innerHTML = icon("x");
closeButton.onclick = () => $("info").close();
$("backup").onclick = () =>
  download(
    "海宁馆-阅读记录.json",
    "application/json",
    JSON.stringify({ version: 1, marks: Object.fromEntries(marks) }, null, 2),
  );
$("restore").onclick = () => $("file").click();
$("file").onchange = async () => {
  try {
    const file = $("file").files[0];
    if (!file) return;
    if (file.size > 500000) throw Error("Oversize backup");
    const data = JSON.parse(await file.text());
    if (data.version !== 1) throw Error("Unknown backup version");
    const entries = readMarks(data.marks);
    for (const [id, value] of entries) marks.set(id, value);
    persist();
    render();
    const skipped = Object.keys(data.marks).length - entries.length;
    $("result").textContent =
      `已导入 ${entries.length} 条阅读记录。` +
      (skipped ? `跳过 ${skipped} 条未收录或无效记录。` : "") +
      (saveOK ? "" : "仅本次有效。");
  } catch {
    $("result").textContent = "无法识别，请选择本页导出的 JSON 阅读记录。";
  } finally {
    $("file").value = "";
  }
};

$("date").textContent = date;
function followLink() {
  const code = location.hash.slice(1);
  const row =
    code &&
    all.find((r) => r.book.category === "摄影" && r.copy.shelf === code);
  go("摄影", row ? rackKey(row.copy) : "");
}
window.addEventListener("hashchange", followLink);
followLink();
