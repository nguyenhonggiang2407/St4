import test from "node:test";
import assert from "node:assert/strict";
import {
  validateState,
  createFilm,
  createViewing,
  updateFilm,
  addViewing,
  filterFilms,
  statistics,
  exportCSV,
} from "../src/domain.js";

const NOW = new Date("2026-11-05T14:00:00.123Z");
const movie = (patch = {}) =>
  createFilm({ id: "film-a", title: "Một bộ phim", ...patch }, { now: NOW });
const entry = (patch = {}) =>
  createViewing({ id: "view-a", date: "2026-11-05", ...patch });
const state = (films = [movie()]) => ({ version: 1, activeFilmId: "", films });

test("title-only creation uses honest unknown metadata and a real injected UTC creation time", () => {
  const film = createFilm({ title: "  Phim của tôi  " }, { now: NOW });
  assert.equal(film.title, "Phim của tôi");
  assert.equal(film.year, 0);
  assert.equal(film.duration, 0);
  assert.equal(film.genre, "");
  assert.equal(film.rating, 0);
  assert.equal(film.status, "watchlist");
  assert.equal(film.poster, "none");
  assert.equal(film.notes, "");
  assert.equal(film.addedAt, NOW.toISOString());
  assert.deepEqual(film.viewings, []);
  assert.notEqual(film.id, createFilm({ title: "Khác" }).id);
  assert.throws(() => createFilm());
});

test("optional explicitly undefined form fields receive defaults without invoking accessors", () => {
  const film = createFilm(
    { id: undefined, title: "Phim tự nhập", notes: undefined },
    { now: NOW },
  );
  assert.equal(typeof film.id, "string");
  assert.equal(film.notes, "");
  const logged = createViewing({
    id: undefined,
    date: "2026-11-05",
    rating: undefined,
  });
  assert.equal(logged.rating, 0);
  let invoked = false;
  const bad = { title: "Không chạy getter" };
  Object.defineProperty(bad, "notes", {
    enumerable: true,
    get() {
      invoked = true;
      return "bad";
    },
  });
  assert.throws(() => createFilm(bad));
  assert.equal(invoked, false);
});

test("blank state and unselected non-empty library both validate", () => {
  assert.deepEqual(validateState(state([])), state([]));
  assert.equal(validateState(state()).activeFilmId, "");
  assert.equal(
    validateState({ ...state(), activeFilmId: "film-a" }).activeFilmId,
    "film-a",
  );
  assert.throws(() => validateState({ ...state(), activeFilmId: "missing" }));
});

test("JSON restore preserves all film and rewatch fields as detached canonical data", () => {
  const original = state([
    movie({
      year: 2019,
      genre: "Hoạt hình",
      duration: 8,
      status: "watched",
      rating: 8,
      notes: "Ghi chú\nriêng 🌿",
      poster: "spring",
      viewings: [entry({ notes: "Xem lại", rating: 9 })],
    }),
  ]);
  const restored = validateState(JSON.stringify(original));
  assert.deepEqual(restored, original);
  restored.films[0].viewings[0].notes = "Khác";
  assert.equal(original.films[0].viewings[0].notes, "Xem lại");
  assert.equal(Object.getPrototypeOf(restored), Object.prototype);
});

test("unrecognized fields/URLs are not persisted and user HTML remains plain text", () => {
  const original = state([
    {
      ...movie({ title: '<img src=x onerror="alert(1)">' }),
      sourceUrl: "javascript:alert(1)",
      admin: true,
    },
  ]);
  original.extra = { token: "not-retained" };
  const restored = validateState(original);
  assert.deepEqual(Object.keys(restored), ["version", "activeFilmId", "films"]);
  assert.equal(restored.films[0].sourceUrl, undefined);
  assert.equal(restored.films[0].admin, undefined);
  assert.equal(restored.films[0].title, '<img src=x onerror="alert(1)">');
});

test("malformed JSON, unsupported versions, prototypes, getters and cycles fail without mutation/execution", () => {
  const original = state(),
    before = JSON.stringify(original);
  for (const invalid of [
    "{",
    "null",
    "[]",
    { ...original, version: 2 },
    Object.create({ version: 1 }),
    '{"version":1,"activeFilmId":"","films":[],"__proto__":{"polluted":true}}',
  ])
    assert.throws(() => validateState(invalid));
  let invoked = false;
  const getter = state();
  Object.defineProperty(getter, "toJSON", {
    enumerable: true,
    get() {
      invoked = true;
      return () => state();
    },
  });
  assert.throws(() => validateState(getter));
  assert.equal(invoked, false);
  const cycle = state();
  cycle.loop = cycle;
  assert.throws(() => validateState(cycle));
  assert.equal({}.polluted, undefined);
  assert.equal(JSON.stringify(original), before);
});

test("4 MiB limits measure UTF-8 before parsing or replacing the current library", () => {
  assert.throws(() => validateState(" ".repeat(4 * 1024 * 1024 + 1)), /4 MB/);
  assert.throws(
    () => validateState({ ...state(), extra: "đ".repeat(2_100_000) }),
    /4 MB/,
  );
  assert.equal(
    validateState(state([movie({ notes: "đ".repeat(4000) })])).films[0].notes
      .length,
    4000,
  );
});

test("library and history bounds accept 500 films/100 viewings and reject overflow/duplicate IDs", () => {
  const films = Array.from({ length: 500 }, (_, i) => movie({ id: "f-" + i }));
  films[0] = movie({
    id: "f-0",
    viewings: Array.from({ length: 100 }, (_, i) => entry({ id: "v-" + i })),
  });
  assert.equal(validateState(state(films)).films.length, 500);
  assert.equal(validateState(state(films)).films[0].viewings.length, 100);
  assert.throws(() =>
    validateState(state([...films, movie({ id: "overflow" })])),
  );
  assert.throws(() => validateState(state([movie(), movie()])));
  assert.throws(() => movie({ viewings: [entry(), entry()] }));
  assert.throws(() =>
    movie({
      viewings: Array.from({ length: 101 }, (_, i) => entry({ id: "v-" + i })),
    }),
  );
});

test("a valid canonical library beyond the old small-node threshold still restores", () => {
  const films = Array.from({ length: 50 }, (_, i) =>
    movie({
      id: "f-" + i,
      notes: "đ".repeat(1000),
      viewings: Array.from({ length: 100 }, (_, n) =>
        entry({ id: "v-" + n, notes: "đ".repeat(50) }),
      ),
    }),
  );
  const json = JSON.stringify(state(films));
  assert.ok(Buffer.byteLength(json, "utf8") < 4 * 1024 * 1024);
  assert.equal(validateState(json).films[49].viewings.length, 100);
});

test("film metadata rejects invalid types, money-like strings, unsupported posters and invalid Unicode", () => {
  for (const patch of [
    { title: "" },
    { title: "a".repeat(181) },
    { year: 1 },
    { year: 1887 },
    { year: 2200 },
    { year: "2019" },
    { year: NaN },
    { duration: -1 },
    { duration: 601 },
    { duration: 1.5 },
    { genre: "g".repeat(81) },
    { notes: "n".repeat(4001) },
    { status: "streaming" },
    { rating: 11 },
    { rating: -1 },
    { rating: 7.5 },
    { poster: "https://example.test/image.jpg" },
    { title: "bad\ud800" },
    { notes: "bad\udc00" },
  ])
    assert.throws(() => movie(patch));
  for (const year of [0, 1888, 2199]) assert.equal(movie({ year }).year, year);
});

test("creation timestamps normalize ISO offsets and reject rolled dates/invalid clocks", () => {
  assert.equal(
    movie({ addedAt: "2026-11-05T21:00:00+07:00" }).addedAt,
    "2026-11-05T14:00:00.000Z",
  );
  assert.equal(
    movie({ addedAt: "2026-11-05T14:00:00Z" }).addedAt,
    "2026-11-05T14:00:00.000Z",
  );
  for (const addedAt of [
    "today",
    "2026-02-29T12:00:00Z",
    "2026-11-05T24:00:00Z",
    "2026-11-05T12:60:00Z",
    "2026-11-05T12:00:00+14:30",
    "2026-11-05",
    "2026-11-05T12:00:00",
  ])
    assert.throws(() => movie({ addedAt }));
  assert.throws(() =>
    createFilm({ title: "Invalid clock" }, { now: new Date("invalid") }),
  );
});

test("viewing creation validates actual calendar dates and preserves per-watch notes/rating", () => {
  const first = createViewing({
    date: "2028-02-29",
    notes: "Xem lại\r\nCùng bạn",
    rating: 9,
  });
  assert.equal(first.notes, "Xem lại\nCùng bạn");
  assert.equal(first.rating, 9);
  assert.notEqual(first.id, createViewing({ date: "2028-02-29" }).id);
  assert.equal(entry().rating, 0);
  for (const patch of [
    { date: "2026-02-29" },
    { date: "1900-02-29" },
    { date: "2026-04-31" },
    { date: "2026-1-01" },
    { rating: 10.5 },
    { notes: "n".repeat(2001) },
  ])
    assert.throws(() => entry(patch));
  assert.equal(entry({ date: "2000-02-29" }).date, "2000-02-29");
  assert.throws(() => createViewing());
});

test("metadata updates preserve ID/date/history, including when status is changed without a viewing log", () => {
  const original = movie({ viewings: [entry({ rating: 7 })] }),
    before = JSON.stringify(original);
  const edited = updateFilm(original, {
    title: "Tên mới",
    status: "watched",
    rating: 9,
    notes: "Ghi chú mới",
  });
  assert.equal(edited.title, "Tên mới");
  assert.equal(edited.id, original.id);
  assert.equal(edited.addedAt, original.addedAt);
  assert.deepEqual(edited.viewings, original.viewings);
  assert.equal(JSON.stringify(original), before);
  edited.viewings[0].notes = "Không được lan sang nguồn";
  assert.equal(original.viewings[0].notes, "");
  assert.equal(updateFilm(movie(), { status: "watched" }).viewings.length, 0);
});

test("metadata patch cannot rewrite identity, creation date or history, and invalid updates are atomic", () => {
  const original = movie({ viewings: [entry()] }),
    before = JSON.stringify(original);
  for (const patch of [
    { id: "other" },
    { addedAt: "2020-01-01T00:00:00Z" },
    { viewings: [] },
    { sourceUrl: "https://example.test" },
    { rating: 11 },
  ])
    assert.throws(() => updateFilm(original, patch));
  assert.equal(JSON.stringify(original), before);
});

test("rewatch logging appends distinct records, marks watched and leaves overall rating unchanged", () => {
  const original = movie({
      status: "watching",
      rating: 6,
      viewings: [entry({ rating: 5 })],
    }),
    before = JSON.stringify(original);
  const first = addViewing(original, {
    date: "2026-11-06",
    notes: "Xem lần hai",
    rating: 9,
  });
  const second = addViewing(first, {
    date: "2026-11-07",
    notes: "Lần ba",
    rating: 8,
  });
  assert.equal(second.status, "watched");
  assert.equal(second.rating, 6);
  assert.deepEqual(
    second.viewings.map((item) => item.rating),
    [5, 9, 8],
  );
  assert.equal(new Set(second.viewings.map((item) => item.id)).size, 3);
  assert.equal(JSON.stringify(original), before);
  assert.throws(() =>
    addViewing(original, { id: "view-a", date: "2026-11-06" }),
  );
});

test("rewatch overflow or invalid input never changes a full history", () => {
  const original = movie({
      viewings: Array.from({ length: 100 }, (_, i) => entry({ id: "v-" + i })),
    }),
    before = JSON.stringify(original);
  assert.throws(() => addViewing(original, { date: "2026-11-06" }));
  assert.throws(() => addViewing(original, { date: "invalid" }));
  assert.equal(JSON.stringify(original), before);
});

test("filters combine status/genre and accent-insensitive searches of title, genre and personal notes", () => {
  const films = [
    movie({
      id: "one",
      title: "Điện ảnh xanh",
      genre: "Hoạt hình",
      notes: "Một buổi tối ở Huế",
      status: "watched",
    }),
    movie({ id: "two", title: "Khác", genre: "Tài liệu", status: "watchlist" }),
    movie({ id: "three", title: "Chưa phân loại" }),
  ];
  const before = JSON.stringify(films);
  assert.deepEqual(
    filterFilms(films, { query: "dien anh" }).map((item) => item.id),
    ["one"],
  );
  assert.deepEqual(
    filterFilms(films, {
      query: "hue",
      status: "watched",
      genre: "hoat hinh",
    }).map((item) => item.id),
    ["one"],
  );
  assert.deepEqual(
    filterFilms(films, { genre: "" }).map((item) => item.id),
    ["three"],
  );
  assert.deepEqual(filterFilms(films, { query: "không tồn tại" }), []);
  assert.equal(JSON.stringify(films), before);
  assert.throws(() => filterFilms(films, { status: "paid" }));
  assert.throws(() => filterFilms(films, { sort: "popular" }));
});

test("sorts use real added dates, personal ratings and known years; stable ties retain input order", () => {
  const films = [
    movie({
      id: "a",
      title: "Zebra",
      year: 0,
      rating: 0,
      addedAt: "2026-01-01T00:00:00Z",
    }),
    movie({
      id: "b",
      title: "Bộ phim",
      year: 2019,
      rating: 8,
      addedAt: "2026-02-01T00:00:00Z",
    }),
    movie({
      id: "c",
      title: "Anh",
      year: 2008,
      rating: 8,
      addedAt: "2026-03-01T00:00:00Z",
    }),
  ];
  const ids = (options) => filterFilms(films, options).map((item) => item.id);
  assert.deepEqual(ids({ sort: "recent" }), ["c", "b", "a"]);
  assert.deepEqual(ids({ sort: "title" }), ["c", "b", "a"]);
  assert.deepEqual(ids({ sort: "rating" }), ["b", "c", "a"]);
  assert.deepEqual(ids({ sort: "year" }), ["b", "c", "a"]);
});

test("statistics keep status, personal ratings and explicit history-derived minutes separate", () => {
  const films = [
    movie({ id: "watched", status: "watched", rating: 8, duration: 90 }),
    movie({
      id: "watching",
      status: "watching",
      rating: 6,
      duration: 60,
      viewings: [entry(), entry({ id: "again" })],
    }),
    movie({ id: "unknown", duration: 0, viewings: [entry()] }),
  ];
  assert.deepEqual(statistics(films), {
    total: 3,
    watchlist: 1,
    watching: 1,
    watched: 1,
    rated: 2,
    averageRating: 7,
    totalViewings: 3,
    loggedMinutes: 120,
  });
  assert.deepEqual(statistics([]), {
    total: 0,
    watchlist: 0,
    watching: 0,
    watched: 0,
    rated: 0,
    averageRating: null,
    totalViewings: 0,
    loggedMinutes: 0,
  });
});

function readCsv(source) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = source.startsWith("\ufeff") ? 1 : 0; i < source.length; i += 1) {
    const c = source[i];
    if (c === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (!quoted && c === ",") {
      row.push(field);
      field = "";
    } else if (!quoted && c === "\r" && source[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else field += c;
  }
  assert.equal(quoted, false);
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

test("CSV exports each film once with UTF-8/header/quoted multiline notes; JSON retains full history", () => {
  const original = state([
    movie({
      title: 'Phim, "Đẹp" 🌿',
      year: 2019,
      genre: "Hoạt hình",
      duration: 8,
      status: "watched",
      rating: 8,
      notes: 'Dòng một\nDòng hai, "hay"',
      viewings: [entry({ notes: "Chỉ có trong JSON" })],
    }),
    movie({ id: "unknown", title: "Chưa có metadata" }),
  ]);
  const before = JSON.stringify(original),
    csv = exportCSV(original);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.endsWith("\r\n"));
  const rows = readCsv(csv);
  assert.deepEqual(rows[0], [
    "Tên phim",
    "Năm",
    "Thể loại",
    "Thời lượng (phút)",
    "Trạng thái",
    "Điểm cá nhân /10",
    "Ghi chú",
    "Ngày thêm",
    "Số lần xem",
  ]);
  assert.deepEqual(rows[1], [
    'Phim, "Đẹp" 🌿',
    "2019",
    "Hoạt hình",
    "8",
    "Đã xem",
    "8",
    'Dòng một\r\nDòng hai, "hay"',
    NOW.toISOString(),
    "1",
  ]);
  assert.deepEqual(rows[2], [
    "Chưa có metadata",
    "",
    "",
    "",
    "Muốn xem",
    "",
    "",
    NOW.toISOString(),
    "0",
  ]);
  assert.equal(rows.length, 3);
  assert.equal(JSON.stringify(original), before);
  assert.equal(
    validateState(before).films[0].viewings[0].notes,
    "Chỉ có trong JSON",
  );
  assert.equal(readCsv(exportCSV(state([]))).length, 1);
});

test("CSV formula-looking user text is prefixed only in the export, including full-width variants", () => {
  const payloads = [
    "=1+2",
    "+1",
    "-1",
    "@SUM(1,2)",
    "＝1+2",
    "＋1",
    "－1",
    "＠SUM(1,2)",
    "\u200b=1+2",
  ];
  const original = state(
    payloads.map((text, i) =>
      movie({ id: "csv-" + i, title: text, genre: text, notes: text }),
    ),
  );
  const before = JSON.stringify(original),
    rows = readCsv(exportCSV(original));
  for (let i = 0; i < payloads.length; i += 1)
    for (const column of [0, 2, 6])
      assert.equal(rows[i + 1][column], "'" + payloads[i]);
  assert.equal(JSON.stringify(original), before);
});

test("an invalid history restore fails without replacing an existing usable state", () => {
  const original = state([movie({ viewings: [entry()] })]),
    before = JSON.stringify(original);
  const invalid = JSON.parse(before);
  invalid.films[0].viewings[0].date = "2026-02-29";
  assert.throws(() => validateState(invalid));
  assert.equal(JSON.stringify(original), before);
  assert.equal(statistics(original.films).totalViewings, 1);
});

test("sparse JavaScript arrays are rejected instead of later becoming null records in JSON", () => {
  assert.throws(() => validateState(state(new Array(1))));
  assert.throws(() => movie({ viewings: new Array(1) }));
  assert.throws(() => filterFilms(new Array(1)));
});
