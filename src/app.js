import {
  validateState,
  createFilm,
  createViewing,
  updateFilm,
  addViewing,
  filterFilms,
  statistics,
  exportCSV,
} from "./domain.js";
import { catalogue, photoCredits } from "./catalog.js";
import { setupOffline } from "./offline.js";

const app = document.querySelector("#app"),
  KEY = "reel:v1";
const statusLabels = {
  watchlist: "Muốn xem",
  watching: "Đang xem",
  watched: "Đã xem",
};
const paths = {
  film: "M4 3h16v18H4Zm0 5h16M4 16h16M8 3v18m8-18v18",
  home: "m3 10 9-7 9 7M5 9v12h14V9m-10 12v-7h6v7",
  library: "M4 4h4v17H4Zm7 0h4v17h-4Zm7 1 4 15-4 1-4-15Z",
  journal: "M4 4h16v17H4Zm4-2v4m8-4v4M8 10h8m-8 4h8m-8 4h5",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m4 5-2 6-6 2 2-6Z",
  plus: "M12 4v16M4 12h16",
  search: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  close: "m5 5 14 14M5 19 19 5",
  menu: "M4 6h16M4 12h16M4 18h16",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2",
  check: "m5 12 4 4L19 6",
  edit: "m15 4 5 5-10 10-6 1 1-6Zm-8 8 5 5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6",
  external: "M14 3h7v7m0-7L10 14M10 5H4v15h15v-6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  upload: "M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5",
  lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Zm7 5v2",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 10v7m0-10v.1",
  data: "M4 5c0-3 16-3 16 0s-16 3-16 0Zm0 0v14c0 3 16 3 16 0V5M4 12c0 3 16 3 16 0",
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.film}"/></svg>`;
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const control = (action, label, symbol, attrs = "") =>
  `<button class="icon-button" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(symbol)}</button>`;
const number = (value) =>
  new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(value);
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const displayDate = (value) => value.split("-").reverse().join("/");
const filmById = (id) => state.films.find((f) => f.id === id);
const reference = (film) => catalogue.find((p) => p.id === film.poster);
const filmImage = (film) => reference(film)?.image;
const score = (rating) => (rating ? `${number(rating)}/10` : "Chưa chấm");
let state,
  storedSnapshot = null,
  protectStored = false,
  storageError = "",
  view = "home",
  query = "",
  status = "all",
  genre = "all",
  sort = "recent",
  sidebarOpen = false,
  undoAction,
  toastTimer,
  offlineStatus = "Đang chuẩn bị ngoại tuyến…",
  offlineController,
  updateReady = false,
  installPrompt;
const empty = () => validateState({ version: 1, activeFilmId: "", films: [] });
try {
  storedSnapshot = localStorage.getItem(KEY);
  state = storedSnapshot ? validateState(storedSnapshot) : empty();
} catch {
  state = empty();
  protectStored = true;
  storageError =
    "Không thể đọc bản lưu. Bản cũ chưa bị ghi đè; thay đổi hiện chỉ giữ trong phiên này.";
}

function notify(message, undo) {
  clearTimeout(toastTimer);
  undoAction = undo;
  const toast = document.querySelector("#toast");
  toast.innerHTML = `<span>${esc(message)}</span>${undo ? "<button data-undo>Hoàn tác</button>" : ""}`;
  toast.classList.add("show");
  toastTimer = setTimeout(
    () => {
      toast.classList.remove("show");
      undoAction = undefined;
    },
    undo ? 12000 : 6500,
  );
}
function commit(next, { restore = false } = {}) {
  state = validateState(next);
  if (restore) {
    protectStored = false;
    storageError = "";
  }
  if (!protectStored) {
    try {
      if (!restore && localStorage.getItem(KEY) !== storedSnapshot) {
        protectStored = true;
        throw new Error(
          "Dữ liệu đã đổi ở tab khác. Xuất JSON bản sửa ở tab này trước khi tải lại.",
        );
      }
      const text = JSON.stringify(state);
      localStorage.setItem(KEY, text);
      storedSnapshot = text;
      storageError = "";
    } catch (error) {
      storageError = protectStored
        ? error.message
        : "Chưa lưu được thay đổi. Hãy xuất JSON trước khi đóng trang.";
    }
  }
  render();
}
function replaceFilm(film) {
  commit({
    ...state,
    films: state.films.map((f) => (f.id === film.id ? film : f)),
  });
}
function changeView(next) {
  view = next;
  sidebarOpen = false;
  render();
  document.querySelector("#main")?.focus({ preventScroll: true });
}
function render() {
  const focused = document.activeElement?.closest("[data-action]"),
    focusKey = focused && app.contains(focused) ? { ...focused.dataset } : null;
  const stats = statistics(state.films),
    titles = {
      home: "Góc chiếu riêng",
      library: "Tủ phim của tôi",
      journal: "Nhật ký xem",
      discover: "Phim mở, có nguồn",
    };
  app.innerHTML = `<div class="workspace">${sidebarOpen ? '<button class="sidebar-shade" data-action="close-sidebar" aria-label="Đóng điều hướng"></button>' : ""}<aside class="sidebar ${sidebarOpen ? "open" : ""}" aria-label="Điều hướng"><a class="brand" href="./" aria-label="REEL trang đầu">REEL<span>FILM JOURNAL</span></a>${control("close-sidebar", "Đóng menu", "close", "data-mobile-close")}<p class="side-label">GÓC ĐIỆN ẢNH CỦA BẠN</p><nav class="side-nav">${[
    ["home", "home", "Góc chiếu riêng"],
    ["library", "library", "Tủ phim"],
    ["journal", "journal", "Nhật ký xem"],
    ["discover", "compass", "Khám phá phim mở"],
  ]
    .map(
      ([key, symbol, title]) =>
        `<button data-action="view" data-view="${key}" class="${view === key ? "active" : ""}" ${view === key ? 'aria-current="page"' : ""}>${icon(symbol)}${title}${key === "library" ? `<span>${stats.total}</span>` : ""}</button>`,
    )
    .join(
      "",
    )}</nav><div class="side-note"><span class="tiny-label">YOUR NEXT FRAME</span><p>Không chỉ xem hết.<br>Còn là nhớ điều gì.</p><button data-action="view" data-view="discover">Khám phá phim mở ${icon("arrow")}</button></div><div class="sidebar-bottom"><p class="privacy">${icon("lock")}<span>Riêng tư trên thiết bị.<small>Không cần tài khoản.</small></span></p><p class="save-state ${storageError ? "warn" : ""}">${storageError ? "Chưa lưu · xuất bản sao JSON" : "Sẵn sàng lưu trên trình duyệt"}</p><p class="offline-state" data-offline-status>${esc(offlineStatus)}</p><button class="quiet-link" data-action="install-app">${icon("download")} Cài trên thiết bị</button><button class="quiet-link" data-action="update-app" ${updateReady ? "" : "hidden"}>Có bản mới · cập nhật</button><button class="quiet-link" data-action="about">${icon("info")} Nguồn phim & quyền riêng tư</button></div></aside><div class="main-shell"><header class="topbar"><div class="breadcrumbs">${control("open-sidebar", "Mở menu", "menu", "data-mobile-menu")}<span>KHÔNG GIAN CÁ NHÂN</span><i>/</i><strong>${titles[view]}</strong></div><div class="top-actions">${control("data", "Sao lưu và khôi phục", "data")}<button class="button primary" data-action="add-film">${icon("plus")}<span>Thêm phim</span></button></div></header><main id="main" tabindex="-1">${storageError ? `<div class="storage-alert" role="status">${icon("info")}<span>${esc(storageError)}</span><button data-action="backup">Xuất JSON</button></div>` : ""}${view === "home" ? renderHome(stats) : view === "library" ? renderLibrary() : view === "journal" ? renderJournal() : renderDiscover()}<footer class="footer"><span>REEL <i>·</i> GIỮ LẠI NHỮNG KHUNG HÌNH ĐÁNG NHỚ.</span><button data-action="about">Nguồn phim & hình ảnh ${icon("external")}</button></footer></main></div></div><input type="file" id="import-file" accept=".json,application/json" hidden>`;
  if (focusKey) {
    const target = [...app.querySelectorAll("[data-action]")].find((n) =>
      Object.entries(focusKey).every(([k, v]) => n.dataset[k] === v),
    );
    if (target && !target.disabled) {
      const box = target.getBoundingClientRect();
      if (
        box.width &&
        box.left >= 0 &&
        box.right <= innerWidth + 1 &&
        box.top >= 0 &&
        box.bottom <= innerHeight + 1
      )
        target.focus({ preventScroll: true });
    }
  }
}
function renderHome(stats) {
  const featured = catalogue.find((f) => f.id === "spring") || catalogue[0];
  const recent = filterFilms(state.films, { sort: "recent" }).slice(0, 4);
  return `<section class="hero">${featured ? `<img src="${esc(featured.hero || featured.image)}" alt="Khung hình phim ${esc(featured.title)}, xem nguồn trong mục bản quyền" fetchpriority="high">` : ""}<div class="hero-shade"></div><div class="hero-copy"><p class="eyebrow"><span></span> NOT JUST WATCHED. REMEMBERED.</p><h1>Mỗi bộ phim,<br>một <em>dấu nhớ.</em></h1><p class="hero-description">Một góc nhỏ cho phim muốn xem,<br>những lần xem lại và cảm nhận của riêng bạn.</p><div class="hero-actions"><button class="button primary" data-action="add-film">${icon("plus")} Thêm phim đầu tiên</button><button class="button glass" data-action="view" data-view="discover">Khám phá phim mở ${icon("arrow")}</button></div></div>${featured ? `<button class="hero-credit" data-action="about">Khung hình ${esc(featured.title)} · nguồn ảnh ${icon("external")}</button>` : ""}<span class="hero-index">01 / YOUR PRIVATE CINEMA</span></section><section class="stats" aria-label="Thống kê tủ phim của bạn">${[
    [stats.total, "PHIM TRONG TỦ", "library"],
    [stats.watchlist, "PHIM MUỐN XEM", "film"],
    [stats.watched, "PHIM ĐÁNH DẤU ĐÃ XEM", "check"],
    [stats.totalViewings, "LƯỢT XEM ĐÃ GHI", "journal"],
  ]
    .map(
      ([value, title, symbol]) =>
        `<article><div>${icon(symbol)}<span>${title}</span></div><strong>${number(value)}</strong></article>`,
    )
    .join(
      "",
    )}</section><section class="section"><div class="section-heading"><div><p class="eyebrow">YOUR COLLECTION</p><h2>Một tủ phim. Rất nhiều câu chuyện.</h2></div><button class="text-button" data-action="view" data-view="library">Tất cả phim ${icon("arrow")}</button></div>${recent.length ? `<div class="film-grid">${recent.map(filmCard).join("")}</div>` : emptyLibrary()}<p class="section-note">Các con số phản ánh dữ liệu bạn nhập; không phải lượt xem hoặc đánh giá cộng đồng.</p></section><section class="journal-invite"><div>${icon("journal")}<div><p class="eyebrow">SAU PHẦN CREDIT</p><h2>Có điều gì bạn muốn giữ lại?</h2><p>Ghi ngày xem, chấm điểm lần xem và vài dòng cảm nhận. Mỗi lần xem lại là một trang mới.</p></div></div><button class="button secondary" data-action="view" data-view="journal">Mở nhật ký ${icon("arrow")}</button></section>`;
}
function emptyLibrary() {
  return `<div class="empty-library"><div class="empty-reel">${icon("film")}</div><div><h3>Tủ phim đang chờ khung hình đầu tiên.</h3><p>Thêm phim của bạn hoặc chọn một phim mở có nguồn. Dữ liệu mẫu không tự thêm vào tủ.</p></div><button class="button secondary" data-action="add-film">${icon("plus")} Thêm phim của tôi</button></div>`;
}
function filmCard(film) {
  const image = filmImage(film);
  return `<article class="film-card" data-film-id="${esc(film.id)}"><button class="poster ${image ? "" : "poster-original"}" data-action="open-film" data-id="${esc(film.id)}" aria-label="Mở phim ${esc(film.title)}">${image ? `<img src="${esc(image)}" alt="Khung hình ${esc(reference(film).title)}" loading="lazy">` : `<span class="poster-monogram">${esc([...film.title].slice(0, 2).join("").toUpperCase())}</span><span class="poster-caption">YOUR OWN STORY</span>`}<span class="status-tag ${film.status}">${statusLabels[film.status]}</span><span class="poster-open">Mở hồ sơ phim ${icon("arrow")}</span></button><div class="film-meta"><p>${film.year || "Chưa ghi năm"} <span>·</span> ${esc(film.genre || "Chưa phân loại")}</p><button class="film-title" data-action="open-film" data-id="${esc(film.id)}">${esc(film.title)}</button><div class="film-bottom"><span>${icon("star")} ${score(film.rating)}</span><button data-action="log-film" data-id="${esc(film.id)}" aria-label="Ghi lần xem: ${esc(film.title)}">${icon("plus")} Ghi lần xem</button></div></div></article>`;
}
function libraryGrid() {
  const films = filterFilms(state.films, { query, status, genre, sort });
  return films.length
    ? films.map(filmCard).join("")
    : `<div class="empty-results"><h3>Chưa có phim phù hợp.</h3><p>Thử đổi bộ lọc, hoặc thêm một bộ phim bạn muốn nhớ.</p><button class="button secondary" data-action="add-film">Thêm phim</button></div>`;
}
function renderLibrary() {
  const genres = [
    ...new Set(state.films.map((f) => f.genre).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  if (genre !== "all" && !genres.includes(genre)) genre = "all";
  return `<section class="section page-top"><p class="eyebrow">THE COLLECTION</p><div class="section-heading"><div><h1>Tủ phim của tôi<span class="title-count">${state.films.length}</span></h1><p class="page-description">Những phim đã gặp, và những phim đang chờ một buổi tối đẹp.</p></div><button class="button secondary" data-action="add-film">${icon("plus")} Thêm phim mới</button></div><div class="library-toolbar"><label class="search-field">${icon("search")}<input id="film-search" type="search" maxlength="500" aria-label="Tìm phim" placeholder="Tìm tên phim, thể loại, ghi chú…" value="${esc(query)}"></label><label class="select-field">Thể loại<select id="genre-filter" aria-label="Lọc thể loại"><option value="all">Mọi thể loại</option>${genres.map((g) => `<option value="${esc(g)}" ${genre === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label><label class="select-field">Sắp xếp<select id="sort-filter" aria-label="Sắp xếp phim">${[
    ["recent", "Mới thêm"],
    ["title", "Tên phim A–Z"],
    ["rating", "Điểm cá nhân"],
    ["year", "Năm phát hành"],
  ]
    .map(
      ([key, title]) =>
        `<option value="${key}" ${sort === key ? "selected" : ""}>${title}</option>`,
    )
    .join(
      "",
    )}</select></label></div><div class="status-filters" aria-label="Lọc trạng thái">${[["all", "Tất cả"], ...Object.entries(statusLabels)].map(([key, title]) => `<button data-action="filter-status" data-status="${key}" class="${status === key ? "active" : ""}" aria-pressed="${status === key}">${title}</button>`).join("")}</div><div class="film-grid" id="library-grid">${libraryGrid()}</div></section>`;
}
function renderJournal() {
  const entries = state.films
    .flatMap((f) => f.viewings.map((v) => ({ film: f, viewing: v })))
    .sort((a, b) => b.viewing.date.localeCompare(a.viewing.date));
  return `<section class="section page-top"><div class="section-heading"><div><p class="eyebrow">AFTER THE CREDITS</p><h1>Nhật ký xem.</h1><p class="page-description">${entries.length} lần xem bạn đã ghi. Trạng thái “đã xem” không tự tạo một lần xem.</p></div><button class="button primary" data-action="choose-log">${icon("plus")} Ghi lần xem</button></div>${entries.length ? `<div class="journal-list">${entries.map(({ film, viewing: v }) => `<article class="journal-entry"><time datetime="${v.date}"><strong>${esc(v.date.slice(8))}</strong><span>${esc(v.date.slice(5, 7))} / ${esc(v.date.slice(0, 4))}</span></time><div class="journal-content"><button class="journal-film" data-action="open-film" data-id="${esc(film.id)}">${esc(film.title)} ${icon("arrow")}</button><p class="journal-rating">${icon("star")} Điểm lần xem: ${score(v.rating)}</p><p class="journal-notes">${esc(v.notes || "Bạn chưa ghi cảm nhận cho lần xem này.")}</p></div><div class="entry-actions">${control("edit-viewing", "Sửa lần xem: " + film.title, "edit", `data-id="${esc(film.id)}" data-viewing="${esc(v.id)}"`)}${control("delete-viewing", "Xóa lần xem: " + film.title, "trash", `data-id="${esc(film.id)}" data-viewing="${esc(v.id)}"`)}</div></article>`).join("")}</div>` : `<div class="empty-journal">${icon("journal")}<h2>Đừng để phần credit là dấu chấm hết.</h2><p>Chọn phim trong tủ rồi ghi ngày xem và cảm nhận. Lần xem lại được giữ thành mục riêng.</p><button class="button secondary" data-action="choose-log">Ghi trang đầu tiên</button></div>`}</section>`;
}
function renderDiscover() {
  return `<section class="section page-top"><p class="eyebrow">OPEN FILMS, OPEN STORIES</p><h1>Phim mở. Cảm xúc thật.</h1><p class="page-description">Một tuyển chọn nhỏ từ Blender Open Movies. Thông tin và khung hình có nguồn, có giấy phép; bạn chọn phim nào để đưa vào tủ.</p><div class="discover-grid">${catalogue.map((f) => `<article class="discover-card"><img src="${esc(f.image)}" alt="Khung hình phim ${esc(f.title)}" loading="lazy"><div><p class="eyebrow">${f.year} <span>·</span> ${f.duration} PHÚT</p><h2>${esc(f.title)}</h2><p>${esc(f.description)}</p><p class="credit-note">${esc(f.credit)}</p><div class="discover-actions"><button class="button primary" data-action="add-catalogue" data-catalogue="${esc(f.id)}">${icon("plus")} Thêm vào tủ</button><a class="button secondary" href="${esc(f.watchUrl || f.sourceUrl)}" target="_blank" rel="noopener noreferrer">Trang phim chính thức ${icon("external")}</a></div></div></article>`).join("")}</div><p class="section-note">Liên kết mở website bên ngoài và cần mạng. REEL là sổ phim cá nhân; không phát hoặc phân phối video.</p></section>`;
}

function dialog(title, subtitle, body, submit, { wide = false } = {}) {
  const previous = document.activeElement,
    node = document.createElement("dialog");
  node.id = "reel-dialog";
  if (wide) node.classList.add("wide");
  node.setAttribute("aria-labelledby", "dialog-title");
  node.innerHTML = `<div class="dialog-head"><div><p class="eyebrow">REEL / YOUR PRIVATE JOURNAL</p><h2 id="dialog-title">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div><button class="icon-button" data-close type="button" aria-label="Đóng hộp thoại">${icon("close")}</button></div><div class="dialog-body">${body}</div>`;
  document.querySelector("#dialog-root").append(node);
  node.addEventListener("click", (e) => {
    if (e.target.closest("[data-close],[data-cancel]")) node.close();
  });
  node.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const choices = [
        ...node.querySelectorAll(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]",
        ),
      ].filter(
        (n) =>
          n.tabIndex >= 0 &&
          n.getClientRects().length &&
          getComputedStyle(n).visibility !== "hidden",
      ),
      first = choices[0],
      last = choices.at(-1);
    if (!first) {
      event.preventDefault();
      node.focus();
    } else if (
      event.shiftKey &&
      (document.activeElement === first ||
        !node.contains(document.activeElement))
    ) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (document.activeElement === last ||
        !node.contains(document.activeElement))
    ) {
      event.preventDefault();
      first.focus();
    }
  });
  node.addEventListener("close", () => {
    node.remove();
    const choices = [
      previous,
      previous?.id ? document.getElementById(previous.id) : null,
      ...app.querySelectorAll("button:not(:disabled)"),
    ];
    choices
      .find((n) => {
        if (!n?.isConnected || n.disabled) return false;
        const b = n.getBoundingClientRect();
        return (
          b.width &&
          b.left >= 0 &&
          b.right <= innerWidth + 1 &&
          b.top >= 0 &&
          b.bottom <= innerHeight + 1
        );
      })
      ?.focus({ preventScroll: true });
  });
  if (submit)
    node.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      try {
        submit(new FormData(e.target), node);
      } catch (error) {
        node.querySelector(".form-error").textContent =
          error.message || "Chưa lưu được; hãy kiểm tra dữ liệu.";
      }
    });
  node.showModal();
  return node;
}
const field = (label, name, value, type = "text", attrs = "", full = false) =>
  `<label class="field ${full ? "full" : ""}">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
function filmDialog(existing, selected) {
  const preset = existing || selected || {};
  dialog(
    existing ? "Điều chỉnh hồ sơ phim." : "Một bộ phim cho tủ của bạn.",
    "Chỉ cần tên phim để bắt đầu. Bạn có thể bổ sung thông tin sau.",
    `<form><div class="form-grid">${field("Tên phim", "title", preset.title || "", "text", 'required maxlength="180" autofocus placeholder="Bộ phim bạn muốn nhớ…"', true)}${field("Năm phát hành (tùy chọn)", "year", preset.year || "", "number", 'min="1888" max="2199" step="1" placeholder="Chưa rõ"')}${field("Thời lượng (phút, tùy chọn)", "duration", preset.duration || "", "number", 'min="0" max="600" step="1" placeholder="Chưa ghi"')}${field("Thể loại", "genre", preset.genre || "", "text", 'maxlength="80" placeholder="Ví dụ: Hoạt hình"')}<label class="field">Trạng thái<select name="status" aria-label="Trạng thái phim">${Object.entries(
      statusLabels,
    )
      .map(
        ([key, title]) =>
          `<option value="${key}" ${key === (preset.status || "watchlist") ? "selected" : ""}>${title}</option>`,
      )
      .join(
        "",
      )}</select></label><label class="field">Điểm cá nhân<select name="rating" aria-label="Điểm cá nhân">${Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${i === (preset.rating || 0) ? "selected" : ""}>${i ? i + "/10" : "Chưa chấm"}</option>`).join("")}</select></label><label class="field full">Ghi chú về phim<textarea name="notes" maxlength="4000" placeholder="Một lý do muốn xem, một câu hỏi, một cảm nhận…">${esc(preset.notes || "")}</textarea></label><p class="field-note full">Điểm là của riêng bạn. Phim tự nhập dùng bìa chữ do REEL tạo; không tự tải poster từ dịch vụ bên ngoài.</p></div><p class="form-error" role="alert"></p><div class="dialog-actions">${existing ? '<button type="button" class="danger-link" data-delete-film>Xóa phim</button>' : ""}<button type="button" class="button secondary" data-cancel>Để sau</button><button class="button primary" type="submit">${existing ? "Lưu phim" : "Thêm vào tủ phim"}</button></div></form>`,
    (data, node) => {
      if (!existing && state.films.length >= 500)
        throw new Error(
          "Tủ phim hỗ trợ tối đa 500 phim. Hãy xuất bản sao hoặc xóa một phim trước.",
        );
      const values = {
        title: data.get("title"),
        year: Number(data.get("year") || 0),
        duration: Number(data.get("duration") || 0),
        genre: data.get("genre"),
        status: data.get("status"),
        rating: Number(data.get("rating")),
        notes: data.get("notes"),
      };
      if (existing) replaceFilm(updateFilm(existing, values));
      else {
        const created = createFilm({
          ...values,
          poster: selected?.id || "none",
        });
        view = "library";
        query = "";
        status = "all";
        genre = "all";
        sidebarOpen = false;
        commit({
          ...state,
          activeFilmId: created.id,
          films: [...state.films, created],
        });
      }
      node.close();
      notify(existing ? "Đã lưu hồ sơ phim." : "Đã thêm phim vào tủ riêng.");
    },
  );
  document
    .querySelector("[data-delete-film]")
    ?.addEventListener("click", () => {
      document.querySelector("#reel-dialog").close();
      confirmDeleteFilm(existing);
    });
}
function openFilm(film) {
  if (!film) return;
  const ref = reference(film);
  const node = dialog(
    film.title,
    `${film.year || "Chưa ghi năm"} · ${film.genre || "Chưa phân loại"} · ${film.duration ? film.duration + " phút" : "Chưa ghi thời lượng"}`,
    `<div class="film-detail"><div class="detail-image">${filmImage(film) ? `<img src="${esc(filmImage(film))}" alt="Khung hình ${esc(ref.title)}">` : `<span>${esc([...film.title].slice(0, 2).join("").toUpperCase())}</span>`}</div><div><p class="detail-state"><span class="status-tag ${film.status}">${statusLabels[film.status]}</span><span>${icon("star")} Điểm cá nhân ${score(film.rating)}</span></p><h3>Điều muốn nhớ</h3><p class="detail-notes">${esc(film.notes || "Bạn chưa ghi chú về phim này.")}</p><p class="section-note">${film.viewings.length} lần xem đã ghi. Điểm lần xem được lưu riêng với điểm hồ sơ phim.</p><div class="detail-actions"><button class="button primary" data-detail-log>${icon("plus")} Ghi lần xem</button><button class="button secondary" data-detail-edit>${icon("edit")} Sửa phim</button></div>${ref ? `<a class="source-link" href="${esc(ref.watchUrl || ref.sourceUrl)}" target="_blank" rel="noopener noreferrer">Trang phim chính thức ${icon("external")}</a><p class="credit-note">${esc(ref.credit)}</p>` : ""}</div></div>${
      film.viewings.length
        ? `<div class="detail-history"><h3>Những lần đã gặp</h3>${film.viewings
            .slice()
            .sort((a, b) => b.date.localeCompare(a.date))
            .map(
              (v) =>
                `<article><div><strong>${displayDate(v.date)}</strong><span>${score(v.rating)}</span><p>${esc(v.notes || "Chưa ghi cảm nhận.")}</p></div><button class="icon-button" data-detail-viewing="${esc(v.id)}" aria-label="Sửa lần xem ngày ${displayDate(v.date)}">${icon("edit")}</button></article>`,
            )
            .join("")}</div>`
        : ""
    }`,
    undefined,
    { wide: true },
  );
  node.querySelector("[data-detail-edit]").addEventListener("click", () => {
    node.close();
    filmDialog(film);
  });
  node.querySelector("[data-detail-log]").addEventListener("click", () => {
    node.close();
    viewingDialog(film);
  });
  node.querySelectorAll("[data-detail-viewing]").forEach((button) =>
    button.addEventListener("click", () => {
      node.close();
      viewingDialog(
        film,
        film.viewings.find((v) => v.id === button.dataset.detailViewing),
      );
    }),
  );
}
function viewingDialog(film, existing) {
  dialog(
    existing ? "Chỉnh lại trang nhật ký." : "Sau phần credit, bạn nhớ điều gì?",
    film.title,
    `<form><div class="form-grid">${field("Ngày xem", "date", existing?.date || localDate(), "date", 'required min="1888-01-01" max="2199-12-31"')}<label class="field">Điểm lần xem<select name="rating" aria-label="Điểm lần xem">${Array.from({ length: 11 }, (_, i) => `<option value="${i}" ${i === (existing?.rating || 0) ? "selected" : ""}>${i ? i + "/10" : "Chưa chấm"}</option>`).join("")}</select></label><label class="field full">Cảm nhận lần xem<textarea name="notes" maxlength="2000" autofocus placeholder="Một cảnh, một câu thoại, hoặc chỉ là tâm trạng hôm ấy…">${esc(existing?.notes || "")}</textarea></label><p class="field-note full">Ghi một lần xem sẽ đánh dấu phim đã xem. Điểm hồ sơ phim vẫn là lựa chọn riêng của bạn.</p></div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-cancel>Để sau</button><button class="button primary" type="submit">${existing ? "Lưu lần xem" : "Ghi vào nhật ký"}</button></div></form>`,
    (data, node) => {
      const values = {
        id: existing?.id,
        date: data.get("date"),
        rating: Number(data.get("rating")),
        notes: data.get("notes"),
      };
      const next = existing
        ? {
            ...film,
            viewings: film.viewings.map((v) =>
              v.id === existing.id ? createViewing(values) : v,
            ),
          }
        : addViewing(film, values);
      replaceFilm(next);
      node.close();
      notify(existing ? "Đã sửa lần xem." : "Đã ghi một lần xem vào nhật ký.");
    },
  );
}
function chooseLog() {
  if (!state.films.length) {
    filmDialog();
    return;
  }
  const node = dialog(
    "Chọn một bộ phim.",
    "Mỗi lần xem lại được giữ thành một trang riêng.",
    `<div class="choose-film">${state.films.map((f) => `<button data-choice="${esc(f.id)}"><span>${esc(f.title)}</span><small>${f.year || "Chưa ghi năm"} · ${statusLabels[f.status]}</small>${icon("arrow")}</button>`).join("")}</div>`,
  );
  node.querySelectorAll("[data-choice]").forEach((b) =>
    b.addEventListener("click", () => {
      node.close();
      viewingDialog(filmById(b.dataset.choice));
    }),
  );
}
function confirmDeleteFilm(film) {
  dialog(
    "Xóa phim khỏi tủ?",
    "Bạn có thể xuất JSON trước để giữ bản sao.",
    `<p class="dialog-copy">${esc(film.title)} và ${film.viewings.length} mục nhật ký sẽ được xóa khỏi trình duyệt này.</p><form><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button secondary" type="button" data-cancel>Giữ phim</button><button class="button danger" type="submit">Xóa phim</button></div></form>`,
    (_, node) => {
      commit({
        ...state,
        activeFilmId: state.activeFilmId === film.id ? "" : state.activeFilmId,
        films: state.films.filter((f) => f.id !== film.id),
      });
      node.close();
      notify("Đã xóa phim và nhật ký của phim.", () => {
        if (!state.films.some((f) => f.id === film.id))
          commit({ ...state, films: [...state.films, film] });
      });
    },
  );
}
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function backup() {
  download(
    "reel-backup.json",
    JSON.stringify(state, null, 2),
    "application/json;charset=utf-8",
  );
  notify("Đã xuất bản sao JSON, bao gồm toàn bộ nhật ký.");
}
function dataDialog() {
  const node = dialog(
    "Tủ phim ở trong tay bạn.",
    "Sao lưu trước khi đổi máy hoặc xóa dữ liệu trình duyệt.",
    `<div class="data-options"><button data-data-backup>${icon("download")}<span><strong>Xuất bản sao JSON</strong><small>Toàn bộ phim và lịch sử xem; dùng để khôi phục.</small></span>${icon("arrow")}</button><button data-data-csv>${icon("download")}<span><strong>Xuất tủ phim CSV</strong><small>Mỗi phim một dòng tổng hợp. JSON giữ đầy đủ nhật ký.</small></span>${icon("arrow")}</button><button data-data-import>${icon("upload")}<span><strong>Nhập bản sao JSON</strong><small>Kiểm tra dữ liệu và xác nhận trước khi thay bản hiện tại.</small></span>${icon("arrow")}</button></div><p class="field-note">Dữ liệu thuộc browser và thiết bị hiện tại, không tự đồng bộ. Có thể lưu tối đa 500 phim và 100 lần xem mỗi phim trong bản sao 4 MiB.</p>`,
  );
  node.querySelector("[data-data-backup]").addEventListener("click", backup);
  node.querySelector("[data-data-csv]").addEventListener("click", () => {
    download("reel-films.csv", exportCSV(state), "text/csv;charset=utf-8");
    notify("Đã xuất bảng tổng hợp tủ phim.");
  });
  node.querySelector("[data-data-import]").addEventListener("click", () => {
    node.close();
    document.querySelector("#import-file").click();
  });
}
function about() {
  dialog(
    "Một góc chiếu, của riêng bạn.",
    "REEL — phát triển từ bài giao diện St4.",
    `<div class="dialog-copy"><p>REEL lưu tủ phim và nhật ký trên trình duyệt, không đăng nhập hoặc gửi cảm nhận tới máy chủ. Hãy sao lưu JSON khi chuyển máy hoặc trước khi xóa dữ liệu.</p><p>Phim muốn xem và những lần xem được ghi riêng. Điểm hiển thị là điểm do bạn nhập; không có điểm IMDb, đánh giá cộng đồng hoặc số lượt xem giả.</p><p>Bộ sưu tập khám phá gồm phim mở có nguồn. REEL không lưu hoặc phát video; liên kết tới website chính thức sẽ cần mạng. Phim tự nhập dùng bìa chữ nguyên bản, không tự tải poster.</p><p>Giao diện St4 gốc và lịch sử được giữ trong thư mục legacy; ảnh/font ngoài chưa xác minh của bản gốc không nằm trong bản dựng mới.</p><p><a href="https://github.com/nguyenhonggiang2407/St4" target="_blank" rel="noopener noreferrer">Source, lịch sử và giấy phép ${icon("external")}</a></p><h3>Khung hình phim có nguồn</h3>${photoCredits.map((p) => `<div class="credit-entry"><strong>${esc(p.title)}</strong><span>${esc(p.author)} · ${esc(p.license)}</span><a href="${esc(p.sourceUrl)}" target="_blank" rel="noopener noreferrer">Nguồn hình ảnh</a> <a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener noreferrer">Giấy phép</a></div>`).join("")}<p>Font và mã hạ tầng có giấy phép riêng, được giữ trong LICENSES và THIRD_PARTY_NOTICES.</p></div>`,
    undefined,
    { wide: true },
  );
}

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action,
    film = filmById(button.dataset.id);
  try {
    if (action === "view") {
      changeView(button.dataset.view);
      return;
    }
    if (action === "add-film") {
      filmDialog();
      return;
    }
    if (action === "open-film") {
      openFilm(film);
      return;
    }
    if (action === "log-film") {
      viewingDialog(film);
      return;
    }
    if (action === "choose-log") {
      chooseLog();
      return;
    }
    if (action === "add-catalogue") {
      filmDialog(
        undefined,
        catalogue.find((f) => f.id === button.dataset.catalogue),
      );
      return;
    }
    if (action === "filter-status") {
      status = button.dataset.status;
      render();
      return;
    }
    if (action === "edit-viewing") {
      viewingDialog(
        film,
        film.viewings.find((v) => v.id === button.dataset.viewing),
      );
      return;
    }
    if (action === "delete-viewing") {
      const removed = film.viewings.find(
        (v) => v.id === button.dataset.viewing,
      );
      replaceFilm({
        ...film,
        viewings: film.viewings.filter((v) => v.id !== removed.id),
      });
      notify("Đã xóa mục nhật ký. Trạng thái phim được giữ nguyên.", () => {
        const current = filmById(film.id);
        if (!current) throw new Error("Phim không còn trong tủ.");
        if (!current.viewings.some((v) => v.id === removed.id))
          replaceFilm({ ...current, viewings: [...current.viewings, removed] });
      });
      return;
    }
    if (action === "open-sidebar" || action === "close-sidebar") {
      sidebarOpen = action === "open-sidebar";
      render();
      return;
    }
    if (action === "data") {
      dataDialog();
      return;
    }
    if (action === "backup") {
      backup();
      return;
    }
    if (action === "about") {
      about();
      return;
    }
    if (action === "install-app") {
      if (installPrompt) {
        installPrompt.prompt().finally(() => {
          installPrompt = undefined;
        });
      } else
        dialog(
          "Mang tủ phim theo bên mình.",
          "Không cần tài khoản.",
          `<div class="dialog-copy"><p>Chrome/Edge: mở menu và chọn Cài đặt ứng dụng khi được hỗ trợ. Safari iPhone/iPad: Chia sẻ → Thêm vào Màn hình chính.</p><p>Chờ báo sẵn sàng ngoại tuyến trước khi mất mạng. Tủ phim, nhật ký và hình ảnh đã lưu sẽ dùng được; website phim bên ngoài cần mạng. Cài đặt không đồng bộ dữ liệu sang máy khác.</p></div>`,
        );
      return;
    }
    if (action === "update-app") {
      if (storageError || protectStored) {
        notify(
          "Hãy xuất JSON bản sửa hiện tại rồi chủ động tải lại để cập nhật.",
        );
        return;
      }
      offlineController
        ?.applyUpdate()
        .then((applied) => {
          if (!applied) {
            notify("Bạn đang dùng bản hiện tại.");
            return;
          }
          if (
            storageError ||
            protectStored ||
            document.querySelector("dialog[open]")
          ) {
            notify(
              "Bản mới đã sẵn sàng. Lưu bản nháp hoặc xuất JSON trước khi chủ động tải lại.",
            );
            return;
          }
          location.reload();
        })
        .catch(() =>
          notify("Chưa cập nhật được. Dữ liệu hiện tại vẫn được giữ."),
        );
      return;
    }
  } catch (error) {
    notify(error.message || "Chưa thực hiện được thao tác.");
  }
});
app.addEventListener("input", (event) => {
  if (event.target.id === "film-search") {
    query = event.target.value.slice(0, 500).toWellFormed();
    event.target.value = query;
    document.querySelector("#library-grid").innerHTML = libraryGrid();
  }
});
app.addEventListener("change", async (event) => {
  if (event.target.id === "genre-filter" || event.target.id === "sort-filter") {
    if (event.target.id === "genre-filter") genre = event.target.value;
    else sort = event.target.value;
    document.querySelector("#library-grid").innerHTML = libraryGrid();
    return;
  }
  if (event.target.id !== "import-file") return;
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 4 * 1024 * 1024) throw new Error("Bản sao vượt quá 4 MiB.");
    const imported = validateState(await file.text());
    dialog(
      "Khôi phục tủ phim?",
      "Chỉ tiếp tục nếu bạn muốn thay dữ liệu hiện tại.",
      `<p class="dialog-copy">Bản sao có ${imported.films.length} phim và ${imported.films.reduce((n, f) => n + f.viewings.length, 0)} lần xem. Hãy xuất JSON hiện tại trước nếu cần giữ cả hai.</p><form><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button secondary" type="button" data-cancel>Giữ dữ liệu hiện tại</button><button class="button primary" type="submit">Thay dữ liệu hiện tại</button></div></form>`,
      (_, node) => {
        query = "";
        status = "all";
        genre = "all";
        view = "library";
        commit(imported, { restore: true });
        node.close();
        notify("Đã khôi phục tủ phim và nhật ký.");
      },
    );
  } catch (error) {
    notify("Không nhập dữ liệu: " + (error.message || "File không hợp lệ."));
  } finally {
    event.target.value = "";
  }
});
document.querySelector("#toast").addEventListener("click", (event) => {
  if (event.target.closest("[data-undo]") && undoAction) {
    const callback = undoAction;
    undoAction = undefined;
    try {
      callback();
      notify("Đã hoàn tác.");
    } catch (error) {
      notify("Không thể hoàn tác: " + error.message);
    }
  }
});
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    sidebarOpen &&
    !document.querySelector("dialog[open]")
  ) {
    sidebarOpen = false;
    render();
  }
});
window.addEventListener("storage", (event) => {
  if (event.key !== KEY && event.key !== null) return;
  if (event.key !== null && event.newValue === storedSnapshot) return;
  protectStored = true;
  storageError =
    "Dữ liệu đã đổi ở tab khác. Bản sửa ở tab này vẫn còn; xuất JSON trước khi tải lại.";
  const line = document.querySelector(".save-state");
  if (line) {
    line.textContent = "Tab khác đã thay đổi dữ liệu · xuất bản sao";
    line.classList.add("warn");
  }
  notify(storageError);
});
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
function refreshOffline() {
  document
    .querySelectorAll("[data-offline-status]")
    .forEach((n) => (n.textContent = offlineStatus));
  document
    .querySelectorAll('[data-action="update-app"]')
    .forEach((n) => (n.hidden = !updateReady));
}
render();
setupOffline({
  onStatus(info) {
    offlineStatus = info.message;
    updateReady = info.updateReady;
    refreshOffline();
  },
  onUpdate() {
    updateReady = true;
    refreshOffline();
  },
})
  .then((controller) => {
    offlineController = controller;
  })
  .catch(() => {
    offlineStatus = "Chưa chuẩn bị được ngoại tuyến. Hãy giữ bản sao JSON.";
    refreshOffline();
  });
