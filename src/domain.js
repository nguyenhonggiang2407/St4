/** Personal film-journal rules. No network, DOM, storage or runtime packages. */
const STATUSES = ["watchlist", "watching", "watched"];
const POSTERS = ["bunny", "sintel", "steel", "spring", "none"];
const MAX_BYTES = 4 * 1024 * 1024;
const encoder = new TextEncoder();
const error = (message) => { throw new Error(message); };

function record(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    error(`${label} không hợp lệ.`);
  }
  return value;
}

function boundedInteger(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    error(`${label} phải là số nguyên từ ${min} đến ${max}.`);
  }
  return value;
}

function plainText(value, max, label, { empty = false, multiline = false } = {}) {
  if (typeof value !== "string") error(`${label} phải là văn bản.`);
  const clean = value.replace(/\r\n?/g, "\n").trim();
  if ((!empty && clean === "") || clean.length > max || !clean.isWellFormed() ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(clean) ||
      (!multiline && /[\n\t]/.test(clean))) {
    error(`${label} không hợp lệ hoặc dài quá ${max} ký tự.`);
  }
  return clean;
}

function identifier(value, label, allowEmpty = false) {
  if (allowEmpty && value === "") return "";
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value)) {
    error(`${label} không hợp lệ.`);
  }
  return value;
}

function newId() {
  if (!globalThis.crypto?.randomUUID) error("Trình duyệt chưa hỗ trợ tạo mã an toàn.");
  return globalThis.crypto.randomUUID();
}

function viewingDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    error("Ngày xem phải có dạng YYYY-MM-DD.");
  }
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1888 || year > 2199) error("Năm phải nằm trong khoảng 1888–2199.");
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    error("Ngày không tồn tại trong lịch.");
  }
  return value;
}

/** Accept ISO timestamps with a real calendar date and normalize them to UTC. */
function timestamp(value) {
  if (typeof value !== "string") error("Thời điểm thêm phim không hợp lệ.");
  const parts = value.match(/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d{1,3}))?(Z|([+-])(0\d|1[0-4]):([0-5]\d))$/);
  if (!parts || (parts[8] === "14" && parts[9] !== "00")) error("Thời điểm thêm phim phải là ISO hợp lệ.");
  viewingDate(parts[1]);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() < 1888 || parsed.getUTCFullYear() > 2199) {
    error("Thời điểm thêm phim không hợp lệ.");
  }
  return parsed.toISOString();
}

function clockStamp(now) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) error("Thời điểm hiện tại không hợp lệ.");
  return timestamp(now.toISOString());
}

function viewing(input) {
  record(input, "Lần xem");
  return {
    id: identifier(input.id, "Mã lần xem"),
    date: viewingDate(input.date),
    notes: plainText(input.notes, 2000, "Ghi chú lần xem", { empty: true, multiline: true }),
    rating: boundedInteger(input.rating, 0, 10, "Điểm lần xem"),
  };
}

function film(input) {
  record(input, "Phim");
  const year = boundedInteger(input.year, 0, 2199, "Năm phát hành");
  if (year !== 0 && year < 1888) error("Năm phát hành là 0 nếu chưa ghi, hoặc từ 1888 đến 2199.");
  if (!STATUSES.includes(input.status)) error("Trạng thái phim không hợp lệ.");
  if (!POSTERS.includes(input.poster)) error("Ảnh bìa chưa được hỗ trợ; không dùng URL ảnh bên ngoài.");
  const source = input.viewings === undefined ? [] : input.viewings;
  if (!Array.isArray(source) || source.length > 100) error("Mỗi phim có tối đa 100 lần xem.");
  const viewings = Array.from(source, viewing);
  if (new Set(viewings.map((item) => item.id)).size !== viewings.length) error("Mã lần xem bị trùng.");
  return {
    id: identifier(input.id, "Mã phim"),
    title: plainText(input.title, 180, "Tên phim"),
    year,
    genre: plainText(input.genre, 80, "Thể loại", { empty: true }),
    duration: boundedInteger(input.duration, 0, 600, "Thời lượng"),
    status: input.status,
    rating: boundedInteger(input.rating, 0, 10, "Điểm cá nhân"),
    notes: plainText(input.notes, 4000, "Ghi chú phim", { empty: true, multiline: true }),
    addedAt: timestamp(input.addedAt),
    poster: input.poster,
    viewings,
  };
}

/** Reject executable/non-JSON values without invoking a getter or toJSON hook. */
function inspectJson(value, ancestors = new Set(), depth = 0, count = { nodes: 0 }) {
  if (depth > 30 || ++count.nodes > 1_000_000) error("Bản sao quá phức tạp.");
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) return;
  if (typeof value !== "object") error("Bản sao chỉ được chứa dữ liệu JSON.");
  if (ancestors.has(value)) error("Bản sao có tham chiếu vòng.");
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) error("Mảng dữ liệu không hợp lệ.");
  } else record(value, "Dữ liệu");
  ancestors.add(value);
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (["__proto__", "constructor", "prototype"].includes(name) || descriptor.get || descriptor.set) {
      error("Bản sao có thuộc tính không được phép.");
    }
    inspectJson(descriptor.value, ancestors, depth + 1, count);
  }
  ancestors.delete(value);
}

function library(input) {
  if (!Array.isArray(input) || input.length > 500) error("Thư viện có tối đa 500 phim.");
  const films = Array.from(input, film);
  if (new Set(films.map((item) => item.id)).size !== films.length) error("Mã phim bị trùng.");
  return films;
}

/** Optional form fields may be explicitly undefined before defaults are applied. */
function creationInput(input, label) {
  record(input, label);
  const result = Object.create(null);
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(input))) {
    if (["__proto__", "constructor", "prototype"].includes(name) || descriptor.get || descriptor.set) {
      error(`${label} có thuộc tính không được phép.`);
    }
    if (descriptor.value !== undefined) result[name] = descriptor.value;
  }
  inspectJson(result);
  return result;
}

/** Return a detached canonical state. Rejected input never changes a caller's data. */
export function validateState(input) {
  let data = input;
  if (typeof input === "string") {
    if (encoder.encode(input).byteLength > MAX_BYTES) error("Bản sao tối đa 4 MB.");
    try { data = JSON.parse(input); } catch { error("File không phải JSON hợp lệ."); }
  }
  inspectJson(data);
  if (encoder.encode(JSON.stringify(data)).byteLength > MAX_BYTES) error("Bản sao tối đa 4 MB.");
  record(data, "Bản sao");
  if (data.version !== 1) error("Phiên bản bản sao chưa được hỗ trợ.");
  const films = library(data.films);
  const activeFilmId = identifier(data.activeFilmId, "Phim đang chọn", true);
  if (activeFilmId && !films.some((item) => item.id === activeFilmId)) error("Phim đang chọn không có trong thư viện.");
  return { version: 1, activeFilmId, films };
}

export function createFilm(input = {}, { now = new Date() } = {}) {
  input = creationInput(input, "Phim");
  return film({
    id: input.id ?? newId(),
    title: input.title,
    year: input.year ?? 0,
    genre: input.genre ?? "",
    duration: input.duration ?? 0,
    status: input.status ?? "watchlist",
    rating: input.rating ?? 0,
    notes: input.notes ?? "",
    addedAt: input.addedAt ?? clockStamp(now),
    poster: input.poster ?? "none",
    viewings: input.viewings ?? [],
  });
}

export function createViewing(input = {}) {
  input = creationInput(input, "Lần xem");
  return viewing({ id: input.id ?? newId(), date: input.date, notes: input.notes ?? "", rating: input.rating ?? 0 });
}

const EDITABLE_FIELDS = new Set(["title", "year", "genre", "duration", "status", "rating", "notes", "poster"]);

export function updateFilm(input, patch) {
  const source = film(input);
  record(patch, "Thông tin chỉnh sửa");
  inspectJson(patch);
  if (Object.keys(patch).some((name) => !EDITABLE_FIELDS.has(name))) {
    error("Chỉ sửa thông tin phim; mã, ngày thêm và lịch sử xem phải được giữ nguyên.");
  }
  return film({ ...source, ...patch });
}

/** A new viewing is explicit history; it never silently changes the overall rating. */
export function addViewing(input, entry) {
  const source = film(input);
  const created = createViewing(entry);
  return film({ ...source, status: "watched", viewings: [...source.viewings, created] });
}

const searchable = (value) => value.normalize("NFD").replace(/\p{Mark}/gu, "").replace(/đ/gi, "d").toLowerCase();
const titleOrder = new Intl.Collator("vi", { sensitivity: "base", numeric: true });

export function filterFilms(input, { query = "", status = "all", genre = "all", sort = "recent" } = {}) {
  const films = library(input);
  if (status !== "all" && !STATUSES.includes(status)) error("Bộ lọc trạng thái không hợp lệ.");
  if (!["recent", "title", "rating", "year"].includes(sort)) error("Cách sắp xếp không hợp lệ.");
  const needle = searchable(plainText(query, 500, "Từ khóa", { empty: true }));
  const selectedGenre = searchable(plainText(genre, 80, "Bộ lọc thể loại", { empty: true }));
  const result = films.filter((item) =>
    (status === "all" || item.status === status) &&
    (genre === "all" || searchable(item.genre) === selectedGenre) &&
    (!needle || searchable([item.title, item.genre, item.notes].join("\n")).includes(needle)));
  const compare = sort === "title" ? (a, b) => titleOrder.compare(a.title, b.title)
    : sort === "rating" ? (a, b) => b.rating - a.rating
    : sort === "year" ? (a, b) => b.year - a.year
    : (a, b) => b.addedAt.localeCompare(a.addedAt);
  return result.sort(compare);
}

/** These are self-recorded counts/estimates, not public ratings or measured playback. */
export function statistics(input) {
  const films = library(input);
  const counts = { total: films.length, watchlist: 0, watching: 0, watched: 0, rated: 0, averageRating: null, totalViewings: 0, loggedMinutes: 0 };
  let sum = 0;
  for (const item of films) {
    counts[item.status] += 1;
    if (item.rating > 0) { counts.rated += 1; sum += item.rating; }
    counts.totalViewings += item.viewings.length;
    counts.loggedMinutes += item.duration * item.viewings.length;
  }
  if (counts.rated) counts.averageRating = sum / counts.rated;
  return counts;
}

const STATUS_NAMES = { watchlist: "Muốn xem", watching: "Đang xem", watched: "Đã xem" };

function csvCell(value) {
  const original = String(value);
  const normalized = original.normalize("NFKC").replace(/^[\s\u200b\ufeff]+/u, "");
  const safe = /^[=+@-]/u.test(normalized) ? "'" + original : original;
  return '"' + safe.replace(/"/g, '""').replace(/\r\n?|\n/g, "\r\n") + '"';
}

/** Human-readable film rows; JSON backup is the lossless viewing-history format. */
export function exportCSV(input) {
  const state = validateState(input);
  const rows = [["Tên phim", "Năm", "Thể loại", "Thời lượng (phút)", "Trạng thái", "Điểm cá nhân /10", "Ghi chú", "Ngày thêm", "Số lần xem"]];
  for (const item of state.films) {
    rows.push([item.title, item.year || "", item.genre, item.duration || "", STATUS_NAMES[item.status], item.rating || "", item.notes, item.addedAt, item.viewings.length]);
  }
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
