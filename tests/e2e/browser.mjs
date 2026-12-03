import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat, mkdir } from "node:fs/promises";
import { resolve, relative, extname, sep } from "node:path";
import { chromium, expect } from "@playwright/test";

// Exercise the packaged personal journal at its actual GitHub Pages subpath.
// The driver owns its ephemeral server and fresh headless browser contexts.
const distribution = resolve(process.env.REEL_E2E_DIST || "dist");
const artifacts = resolve(
  process.env.REEL_E2E_ARTIFACTS || "artifacts/browser",
);
const prefix = "/St4/";
const storageKey = "reel:v1";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
let server, browser, base;

before(async () => {
  assert.ok(
    (await stat(resolve(distribution, "index.html"))).isFile(),
    "Build REEL before its browser checks",
  );
  await mkdir(artifacts, { recursive: true });
  server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(
        new URL(request.url, "http://127.0.0.1").pathname,
      );
      if (!["GET", "HEAD"].includes(request.method) || !path.startsWith(prefix))
        throw new Error();
      const local = path.slice(prefix.length) || "index.html";
      if (
        local.includes("\\") ||
        local.split("/").some((part) => part.startsWith("."))
      )
        throw new Error();
      const file = resolve(distribution, local),
        within = relative(distribution, file);
      if (
        within === ".." ||
        within.startsWith(".." + sep) ||
        !(await stat(file)).isFile()
      )
        throw new Error();
      const body = await readFile(file);
      response.writeHead(200, {
        "Content-Type": mime[extname(file)] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      response.end(request.method === "HEAD" ? undefined : body);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain" });
      response.end("Not found");
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${server.address().port}${prefix}`;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : {}),
  });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((done) => server.close(done));
});

async function pageFor(t, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "vi-VN",
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(20000);
  const diagnostics = {
    runtimeErrors: [],
    consoleErrors: [],
    failedRequests: [],
    httpErrors: [],
    externalRequests: [],
    writes: [],
  };
  context.on("request", (request) => {
    if (!["GET", "HEAD"].includes(request.method()))
      diagnostics.writes.push(request.method() + " " + request.url());
    if (
      /^https?:/.test(request.url()) &&
      new URL(request.url()).origin !== new URL(base).origin
    )
      diagnostics.externalRequests.push(request.url());
  });
  context.on("requestfailed", (request) => {
    if (request.failure()?.errorText !== "net::ERR_ABORTED")
      diagnostics.failedRequests.push(
        request.failure()?.errorText + " " + request.url(),
      );
  });
  context.on("response", (response) => {
    if (response.status() >= 400)
      diagnostics.httpErrors.push(response.status() + " " + response.url());
  });
  context.on("page", (opened) => {
    opened.on("pageerror", (error) =>
      diagnostics.runtimeErrors.push(error.message),
    );
    opened.on("console", (message) => {
      if (message.type() === "error")
        diagnostics.consoleErrors.push(message.text());
    });
    opened.on("dialog", async (dialog) => {
      diagnostics.runtimeErrors.push(
        "Unexpected native dialog: " + dialog.message(),
      );
      await dialog.dismiss();
    });
  });
  // The initial page was created before the context page listener above.
  page.on("pageerror", (error) =>
    diagnostics.runtimeErrors.push(error.message),
  );
  page.on("console", (message) => {
    if (message.type() === "error")
      diagnostics.consoleErrors.push(message.text());
  });
  page.on("dialog", async (dialog) => {
    diagnostics.runtimeErrors.push(
      "Unexpected native dialog: " + dialog.message(),
    );
    await dialog.dismiss();
  });
  t.after(async () => {
    try {
      for (const [name, values] of Object.entries(diagnostics))
        assert.deepEqual(
          values,
          [],
          `Unexpected ${name}: ${JSON.stringify(values)}`,
        );
    } finally {
      await context.close();
    }
  });
  return { context, page, diagnostics };
}

async function openApp(page) {
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".loading-state")).toHaveCount(0);
  await expect(page).toHaveTitle(/REEL/i);
  await page.evaluate(async () => document.fonts.ready.then(() => true));
}

async function saved(page) {
  return page.evaluate((key) => {
    const value = localStorage.getItem(key);
    return value === null ? null : JSON.parse(value);
  }, storageKey);
}

async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(
    dimensions.content <= dimensions.viewport + 1,
    JSON.stringify(dimensions),
  );
}

async function realVisuals(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.images) image.loading = "eager";
    await Promise.all([...document.images].map((image) => image.decode()));
    if ([...document.images].some((image) => !image.naturalWidth))
      throw new Error("A real journal image failed to decode");
  });
  await noOverflow(page);
}

async function capture(page, name, fullPage = false) {
  await realVisuals(page);
  await page.screenshot({
    path: resolve(artifacts, name),
    fullPage,
    animations: "disabled",
  });
}

async function downloadedText(page, button, filename) {
  const pending = page.waitForEvent("download");
  await button.click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), filename);
  assert.equal(await download.failure(), null);
  const stream = await download.createReadStream();
  assert.ok(stream, "The export must be an actual browser download");
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

// Parse the actual exported CSV independently of the application's exporter.
function csvRows(text) {
  const rows = [];
  let row = [],
    cell = "",
    quoted = false;
  const source = text.replace(/^\ufeff/, "");
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index++;
      } else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if (char === "\r" && source[index + 1] === "\n" && !quoted) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      index++;
    } else cell += char;
  }
  assert.equal(quoted, false, "CSV fields must have balanced quotes");
  if (row.length || cell) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function scenario(t, options, action) {
  const session = await pageFor(t, options);
  try {
    await action(session);
  } catch (error) {
    console.error(
      "REEL scenario diagnostic:",
      JSON.stringify({
        name: t.name,
        url: session.page.url(),
        ...session.diagnostics,
        body: (
          await session.page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 1500),
      }),
    );
    await session.page
      .screenshot({
        path: resolve(
          artifacts,
          "failure-" +
            t.name.replace(/[^a-z0-9]+/gi, "-").slice(0, 80) +
            ".png",
        ),
        fullPage: false,
      })
      .catch(() => {});
    throw error;
  }
}

async function navigate(page, title) {
  const button = page.locator(".side-nav").getByRole("button", { name: title });
  const onScreen = await button.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.left >= 0 && box.right <= innerWidth + 1;
  });
  if (!onScreen)
    await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  await button.click();
}

async function fillFilm(dialog, values) {
  for (const [key, label] of [
    ["title", "Tên phim"],
    ["year", "Năm phát hành (tùy chọn)"],
    ["duration", "Thời lượng (phút, tùy chọn)"],
    ["genre", "Thể loại"],
  ]) {
    if (values[key] !== undefined)
      await dialog
        .getByLabel(label, { exact: true })
        .fill(values[key] === 0 && key === "year" ? "" : String(values[key]));
  }
  if (values.status !== undefined)
    await dialog
      .getByRole("combobox", { name: "Trạng thái phim", exact: true })
      .selectOption(values.status);
  if (values.rating !== undefined)
    await dialog
      .getByRole("combobox", { name: "Điểm cá nhân", exact: true })
      .selectOption(String(values.rating));
  if (values.notes !== undefined)
    await dialog
      .getByRole("textbox", { name: "Ghi chú về phim", exact: true })
      .fill(values.notes);
}

async function newFilm(page, values = {}, { readSaved = true } = {}) {
  await page
    .locator(".top-actions")
    .getByRole("button", { name: "Thêm phim", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Một bộ phim cho tủ của bạn.",
    exact: true,
  });
  const title = values.title || "Một đêm bên sông";
  await fillFilm(dialog, { title, ...values });
  await dialog
    .getByRole("button", { name: "Thêm vào tủ phim", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Mở phim " + title, exact: true }),
  ).toBeVisible();
  if (!readSaved) return { title };
  return (await saved(page))?.films.find((film) => film.title === title);
}

async function profile(page, title) {
  await page
    .getByRole("button", { name: "Mở phim " + title, exact: true })
    .click();
  return page.getByRole("dialog", { name: title, exact: true });
}

async function editFilm(page, title, values) {
  const detail = await profile(page, title);
  await detail.getByRole("button", { name: "Sửa phim", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Điều chỉnh hồ sơ phim.",
    exact: true,
  });
  await fillFilm(dialog, values);
  await dialog.getByRole("button", { name: "Lưu phim", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function fillViewing(dialog, values) {
  if (values.date !== undefined)
    await dialog.getByLabel("Ngày xem", { exact: true }).fill(values.date);
  if (values.rating !== undefined)
    await dialog
      .getByRole("combobox", { name: "Điểm lần xem", exact: true })
      .selectOption(String(values.rating));
  if (values.notes !== undefined)
    await dialog
      .getByRole("textbox", { name: "Cảm nhận lần xem", exact: true })
      .fill(values.notes);
}

async function newViewing(page, title, values) {
  await page
    .getByRole("button", { name: "Ghi lần xem: " + title, exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Sau phần credit, bạn nhớ điều gì?",
    exact: true,
  });
  await fillViewing(dialog, values);
  await dialog
    .getByRole("button", { name: "Ghi vào nhật ký", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
}

async function dataTools(page) {
  let dialog = page.getByRole("dialog", {
    name: "Tủ phim ở trong tay bạn.",
    exact: true,
  });
  if (!(await dialog.count())) {
    await page
      .getByRole("button", { name: "Sao lưu và khôi phục", exact: true })
      .click();
    dialog = page.getByRole("dialog", {
      name: "Tủ phim ở trong tay bạn.",
      exact: true,
    });
  }
  return dialog;
}

async function backup(page) {
  const dialog = await dataTools(page);
  const value = JSON.parse(
    await downloadedText(
      page,
      dialog.getByRole("button", { name: /^Xuất bản sao JSON/ }),
      "reel-backup.json",
    ),
  );
  await dialog
    .getByRole("button", { name: "Đóng hộp thoại", exact: true })
    .click();
  return value;
}

async function uploadBackup(page, value) {
  const data = page.getByRole("dialog", {
    name: "Tủ phim ở trong tay bạn.",
    exact: true,
  });
  if (await data.count())
    await data
      .getByRole("button", { name: "Đóng hộp thoại", exact: true })
      .click();
  await page.locator("#import-file").setInputFiles({
    name: "journal.json",
    mimeType: "application/json",
    buffer: Buffer.isBuffer(value)
      ? value
      : Buffer.from(
          typeof value === "string" ? value : JSON.stringify(value),
          "utf8",
        ),
  });
  await page.waitForFunction(
    () => document.querySelector("#import-file").value === "",
  );
}

async function restore(page, value) {
  await uploadBackup(page, value);
  await page
    .getByRole("dialog", { name: "Khôi phục tủ phim?", exact: true })
    .getByRole("button", { name: "Thay dữ liệu hiện tại", exact: true })
    .click();
}

const entryFor = (page, date) =>
  page
    .locator(".journal-entry")
    .filter({ has: page.locator(`time[datetime="${date}"]`) });

test(
  "a new journal stays empty and open-film references load real licensed images only when chosen",
  { timeout: 35000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      assert.ok(
        (await saved(page)) === null || (await saved(page)).films.length === 0,
      );
      await expect(page.locator(".film-card")).toHaveCount(0);
      assert.deepEqual(
        await page.locator(".stats article strong").allTextContents(),
        ["0", "0", "0", "0"],
      );
      await capture(page, "welcome-desktop.png");
      await navigate(page, "Khám phá phim mở");
      await expect(page.locator(".discover-card")).toHaveCount(4);
      await realVisuals(page);
      for (const link of await page.locator(".discover-card a").all()) {
        assert.equal(
          new URL(await link.getAttribute("href")).protocol,
          "https:",
        );
        await expect(link).toHaveAttribute("target", "_blank");
        const rel = (await link.getAttribute("rel")).split(/\s+/);
        assert.ok(rel.includes("noopener") && rel.includes("noreferrer"));
      }
      const card = page.locator(".discover-card").filter({
        has: page.getByRole("heading", {
          name: "Big Buck Bunny",
          exact: true,
        }),
      });
      await card
        .getByRole("button", { name: "Thêm vào tủ", exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Một bộ phim cho tủ của bạn.",
        exact: true,
      });
      await expect(dialog.getByLabel("Tên phim", { exact: true })).toHaveValue(
        "Big Buck Bunny",
      );
      await dialog
        .getByRole("button", { name: "Thêm vào tủ phim", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      const film = (await saved(page)).films[0];
      assert.equal(film.poster, "bunny");
      assert.equal(film.rating, 0);
      assert.equal(film.status, "watchlist");
      assert.deepEqual(film.viewings, []);
      await expect(page.locator(".film-card img")).toHaveCount(1);
      await capture(page, "catalogue-choice-desktop.png");
    }),
);

test(
  "film metadata, status and separate viewing ratings/history survive edits and reload",
  { timeout: 45000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      const film = await newFilm(page, {
        title: "Một đêm bên sông",
        year: 2021,
        genre: "Chính kịch",
        duration: 100,
        rating: 8,
        notes: "Dòng một.\nDòng hai cần giữ nguyên.",
      });
      assert.equal(film.status, "watchlist");
      await editFilm(page, film.title, { status: "watching" });
      assert.equal((await saved(page)).films[0].status, "watching");
      await editFilm(page, film.title, { status: "watched" });
      assert.equal((await saved(page)).films[0].status, "watched");
      assert.deepEqual(
        (await saved(page)).films[0].viewings,
        [],
        "Marking watched must not fabricate a viewing entry",
      );
      await newViewing(page, film.title, {
        date: "2031-04-12",
        rating: 6,
        notes: "Lần đầu, một cảm nhận riêng.",
      });
      await newViewing(page, film.title, {
        date: "2031-05-02",
        rating: 9,
        notes: 'Xem lại: "khác trước",\nnhưng vẫn đáng nhớ.',
      });
      let recorded = (await saved(page)).films[0];
      assert.equal(
        recorded.rating,
        8,
        "Viewing ratings never replace the film's personal rating",
      );
      assert.equal(recorded.viewings.length, 2);
      assert.notEqual(recorded.viewings[0].id, recorded.viewings[1].id);
      const viewings = structuredClone(recorded.viewings);
      await editFilm(page, film.title, {
        rating: 7,
        notes: "Ghi chú hồ sơ đã chỉnh.\nVẫn giữ lịch sử xem.",
      });
      recorded = (await saved(page)).films[0];
      assert.deepEqual(recorded.viewings, viewings);
      assert.equal(recorded.addedAt, film.addedAt);
      await navigate(page, "Nhật ký xem");
      const row = entryFor(page, "2031-04-12");
      await row
        .getByRole("button", {
          name: "Sửa lần xem: " + film.title,
          exact: true,
        })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Chỉnh lại trang nhật ký.",
        exact: true,
      });
      await fillViewing(dialog, {
        date: "2031-04-13",
        rating: 5,
        notes: "Ngày và cảm nhận được chỉnh lại.",
      });
      await dialog
        .getByRole("button", { name: "Lưu lần xem", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      recorded = (await saved(page)).films[0];
      assert.equal(
        recorded.viewings.find((item) => item.id === viewings[0].id).date,
        "2031-04-13",
      );
      assert.deepEqual(
        recorded.viewings.find((item) => item.id === viewings[1].id),
        viewings[1],
      );
      assert.equal(recorded.rating, 7);
      await capture(page, "viewing-history-desktop.png");
      const before = await backup(page);
      await page.reload();
      assert.deepEqual(await backup(page), before);
    }),
);

test(
  "library search, status, genre and sort controls filter the actual saved collection",
  { timeout: 40000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      await newFilm(page, {
        title: "Zebra",
        year: 1990,
        genre: "Tài liệu",
        rating: 3,
        status: "watchlist",
      });
      await newFilm(page, {
        title: "Đêm bên sông",
        year: 2022,
        genre: "Chính kịch",
        rating: 9,
        status: "watched",
        notes: "Một thành phố đáng nhớ.",
      });
      await newFilm(page, {
        title: "Alpha",
        year: 2010,
        genre: "Chính kịch",
        rating: 8,
        status: "watching",
      });
      await page
        .getByRole("searchbox", { name: "Tìm phim", exact: true })
        .fill("dem ben song");
      await expect(page.locator(".film-title")).toHaveText("Đêm bên sông");
      await page
        .getByRole("searchbox", { name: "Tìm phim", exact: true })
        .fill("");
      await page
        .getByRole("combobox", { name: "Lọc thể loại", exact: true })
        .selectOption("Chính kịch");
      await expect(page.locator(".film-card")).toHaveCount(2);
      await page
        .locator(".status-filters")
        .getByRole("button", { name: "Đang xem", exact: true })
        .click();
      await expect(page.locator(".film-title")).toHaveText("Alpha");
      await page
        .locator(".status-filters")
        .getByRole("button", { name: "Tất cả", exact: true })
        .click();
      await page
        .getByRole("combobox", { name: "Lọc thể loại", exact: true })
        .selectOption("all");
      await page
        .getByRole("combobox", { name: "Sắp xếp phim", exact: true })
        .selectOption("rating");
      assert.deepEqual(await page.locator(".film-title").allTextContents(), [
        "Đêm bên sông",
        "Alpha",
        "Zebra",
      ]);
      await page
        .getByRole("combobox", { name: "Sắp xếp phim", exact: true })
        .selectOption("year");
      assert.deepEqual(await page.locator(".film-title").allTextContents(), [
        "Đêm bên sông",
        "Alpha",
        "Zebra",
      ]);
      await page
        .getByRole("combobox", { name: "Sắp xếp phim", exact: true })
        .selectOption("title");
      assert.deepEqual(await page.locator(".film-title").allTextContents(), [
        "Alpha",
        "Đêm bên sông",
        "Zebra",
      ]);
      assert.equal(
        (await saved(page)).films.length,
        3,
        "Filtering must not mutate the saved collection",
      );
      await noOverflow(page);
    }),
);

test(
  "real CSV/JSON exports and atomic restore preserve personal notes and complete viewing history",
  { timeout: 55000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      const title = '=HYPERLINK("https://example.invalid","ghi chú")';
      const notes = '<img src=x onerror=alert(1)>\nDòng "hai", giữ nguyên.';
      await newFilm(page, {
        title,
        year: 0,
        genre: "@thử",
        duration: 85,
        rating: 8,
        notes,
      });
      await newViewing(page, title, {
        date: "2031-04-12",
        rating: 6,
        notes: "Lần đầu.",
      });
      await newViewing(page, title, {
        date: "2031-05-02",
        rating: 9,
        notes: "Lần xem lại, có ghi chú.\nDòng thứ hai.",
      });
      await expect(page.locator(".film-card img")).toHaveCount(0);
      const detail = await profile(page, title);
      await expect(detail.locator(".detail-notes")).toHaveText(notes);
      await expect(detail.locator("script")).toHaveCount(0);
      await detail
        .getByRole("button", { name: "Đóng hộp thoại", exact: true })
        .click();
      const original = await backup(page);
      assert.deepEqual(original, await saved(page));
      assert.equal(original.films[0].viewings.length, 2);
      const tools = await dataTools(page);
      const csv = await downloadedText(
        page,
        tools.getByRole("button", { name: /^Xuất tủ phim CSV/ }),
        "reel-films.csv",
      );
      await tools
        .getByRole("button", { name: "Đóng hộp thoại", exact: true })
        .click();
      assert.ok(csv.startsWith("\ufeff"));
      const rows = csvRows(csv);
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
      assert.equal(rows.length, 2);
      assert.equal(rows[1][0], "'" + title);
      assert.equal(rows[1][1], "");
      assert.equal(rows[1][2], "'@thử");
      assert.equal(rows[1][3], "85");
      assert.equal(rows[1][4], "Đã xem");
      assert.equal(
        rows[1][5],
        "8",
        "The film rating stays separate from the two viewing ratings",
      );
      assert.equal(rows[1][6], notes.replaceAll("\n", "\r\n"));
      assert.equal(rows[1][8], "2");
      assert.equal(
        (await saved(page)).films[0].title,
        title,
        "CSV safety must not rewrite the stored title",
      );
      const badRating = structuredClone(original);
      badRating.films[0].rating = 11;
      const badPoster = structuredClone(original);
      badPoster.films[0].poster = "https://example.invalid/poster.jpg";
      const duplicateHistory = structuredClone(original);
      duplicateHistory.films[0].viewings[1].id =
        duplicateHistory.films[0].viewings[0].id;
      for (const bad of [
        "{",
        { ...original, version: 999 },
        badRating,
        badPoster,
        duplicateHistory,
        Buffer.alloc(4 * 1024 * 1024 + 1, 32),
      ]) {
        await uploadBackup(page, bad);
        await expect(page.locator("#toast")).toContainText(
          "Không nhập dữ liệu",
        );
        assert.deepEqual(
          await backup(page),
          original,
          "Rejected imports must leave the whole journal untouched",
        );
      }
      await newFilm(page, { title: "Phim thêm sau bản sao" });
      const newer = await backup(page);
      await uploadBackup(page, original);
      await page
        .getByRole("dialog", { name: "Khôi phục tủ phim?", exact: true })
        .getByRole("button", { name: "Giữ dữ liệu hiện tại", exact: true })
        .click();
      assert.deepEqual(await backup(page), newer);
      await restore(page, original);
      assert.deepEqual(await backup(page), original);
      await page.reload();
      assert.deepEqual(await backup(page), original);
      await restore(page, { version: 1, activeFilmId: "", films: [] });
      await expect(page.locator(".film-card")).toHaveCount(0);
      await page.reload();
      assert.deepEqual(await backup(page), {
        version: 1,
        activeFilmId: "",
        films: [],
      });
    }),
);

async function deleteFilm(page, title) {
  const detail = await profile(page, title);
  await detail.getByRole("button", { name: "Sửa phim", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Điều chỉnh hồ sơ phim.", exact: true })
    .getByRole("button", { name: "Xóa phim", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Xóa phim khỏi tủ?", exact: true })
    .getByRole("button", { name: "Xóa phim", exact: true })
    .click();
}

test(
  "viewing and film deletion undo restore complete records; deleting the final film stays empty",
  { timeout: 45000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      const first = await newFilm(page, {
        title: "Phim có nhật ký",
        rating: 8,
      });
      await newViewing(page, first.title, {
        date: "2031-04-12",
        rating: 5,
        notes: "Một cảm nhận cần giữ.",
      });
      const original = (await saved(page)).films[0];
      await navigate(page, "Nhật ký xem");
      await entryFor(page, "2031-04-12")
        .getByRole("button", {
          name: "Xóa lần xem: " + first.title,
          exact: true,
        })
        .click();
      await expect(page.locator(".journal-entry")).toHaveCount(0);
      assert.equal((await saved(page)).films[0].status, "watched");
      await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
      assert.deepEqual((await saved(page)).films[0], original);
      await navigate(page, "Tủ phim");
      await deleteFilm(page, first.title);
      await expect(page.locator(".film-card")).toHaveCount(0);
      await page.getByRole("button", { name: "Hoàn tác", exact: true }).click();
      assert.deepEqual((await saved(page)).films[0], original);
      await newFilm(page, { title: "Một phim còn lại" });
      await deleteFilm(page, first.title);
      assert.equal((await saved(page)).films.length, 1);
      await deleteFilm(page, "Một phim còn lại");
      assert.deepEqual(await saved(page), {
        version: 1,
        activeFilmId: "",
        films: [],
      });
      await page.reload();
      assert.equal((await backup(page)).films.length, 0);
      await noOverflow(page);
    }),
);

test(
  "corrupt saved data remains protected while the session's journal can still be exported",
  { timeout: 30000 },
  async (t) =>
    scenario(t, {}, async ({ context, page }) => {
      const corrupt = '{"version":1,"films":';
      await context.addInitScript(
        ({ key, value }) => {
          if (localStorage.getItem(key) === null)
            localStorage.setItem(key, value);
        },
        { key: storageKey, value: corrupt },
      );
      await openApp(page);
      await expect(page.locator(".storage-alert")).toContainText(
        /bản cũ chưa bị ghi đè/i,
      );
      await newFilm(
        page,
        { title: "Phim chỉ giữ trong phiên lỗi" },
        { readSaved: false },
      );
      assert.equal(
        await page.evaluate((key) => localStorage.getItem(key), storageKey),
        corrupt,
      );
      const inMemory = await backup(page);
      assert.equal(inMemory.films[0].title, "Phim chỉ giữ trong phiên lỗi");
      assert.equal(
        await page.evaluate((key) => localStorage.getItem(key), storageKey),
        corrupt,
      );
    }),
);

for (const denial of ["quota", "unavailable"]) {
  test(
    `${denial} browser storage keeps recoverable journal edits and a visible warning`,
    { timeout: 30000 },
    async (t) =>
      scenario(t, {}, async ({ context, page }) => {
        await context.addInitScript((mode) => {
          for (const method of mode === "quota"
            ? ["setItem"]
            : ["getItem", "setItem", "removeItem"]) {
            Object.defineProperty(Storage.prototype, method, {
              configurable: true,
              value() {
                throw new DOMException(
                  "Controlled storage failure for the browser check",
                  mode === "quota" ? "QuotaExceededError" : "SecurityError",
                );
              },
            });
          }
        }, denial);
        await openApp(page);
        await newFilm(
          page,
          { title: "Phim cần xuất trước khi đóng trang" },
          { readSaved: false },
        );
        await expect(page.locator(".storage-alert")).toBeVisible();
        const inMemory = await backup(page);
        assert.equal(
          inMemory.films[0].title,
          "Phim cần xuất trước khi đóng trang",
        );
      }),
  );
}

test(
  "a stale tab cannot overwrite a newer personal film edit and can export its own unsaved changes",
  { timeout: 40000 },
  async (t) =>
    scenario(t, {}, async ({ context, page }) => {
      await openApp(page);
      const film = await newFilm(page, {
        title: "Một phim trong hai tab",
        rating: 7,
        notes: "Ghi chú đầu tiên.",
      });
      const second = await context.newPage();
      second.setDefaultTimeout(10000);
      await openApp(second);
      await editFilm(second, film.title, { rating: 9 });
      const newer = await backup(second);
      await expect(page.locator(".save-state")).toContainText("Tab khác");
      await editFilm(page, film.title, {
        notes: "Bản sửa chưa lưu ở tab đầu.",
      });
      await expect(page.locator(".storage-alert")).toContainText("tab khác");
      assert.deepEqual(await saved(page), newer);
      const unsaved = await backup(page);
      assert.equal(unsaved.films[0].notes, "Bản sửa chưa lưu ở tab đầu.");
      assert.equal(unsaved.films[0].rating, 7);
      assert.equal(newer.films[0].rating, 9);
      await page.reload();
      assert.deepEqual(await backup(page), newer);
      await second.close();
    }),
);

test(
  "390px personal journal keeps dialogs, keyboard focus and real assets usable",
  { timeout: 45000 },
  async (t) =>
    scenario(
      t,
      { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      async ({ page }) => {
        await openApp(page);
        await capture(page, "welcome-mobile.png", true);
        await expect(
          page.getByRole("button", {
            name: "Sao lưu và khôi phục",
            exact: true,
          }),
        ).toBeVisible();
        const trigger = page
          .locator(".top-actions")
          .getByRole("button", { name: "Thêm phim", exact: true });
        await trigger.click();
        const dialog = page.getByRole("dialog", {
          name: "Một bộ phim cho tủ của bạn.",
          exact: true,
        });
        await expect(
          dialog.getByLabel("Tên phim", { exact: true }),
        ).toBeFocused();
        for (const direction of ["Tab", "Shift+Tab"]) {
          for (let count = 0; count < 12; count++) {
            await page.keyboard.press(direction);
            assert.ok(
              await page.evaluate(() =>
                Boolean(document.activeElement?.closest("dialog")),
              ),
              "Keyboard focus stays inside the film editor",
            );
          }
        }
        const bounds = await dialog.boundingBox();
        assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 391);
        await page.screenshot({
          path: resolve(artifacts, "film-editor-mobile.png"),
          fullPage: false,
        });
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
        const title = "Một khung hình muốn nhớ trên điện thoại";
        await newFilm(page, {
          title,
          year: 2024,
          duration: 95,
          genre: "Hoạt hình",
          rating: 8,
        });
        await newViewing(page, title, {
          date: "2031-04-12",
          rating: 6,
          notes: "Cảm nhận trên điện thoại.\nMột dòng nữa vẫn được giữ.",
        });
        await navigate(page, "Nhật ký xem");
        await expect(page.locator(".journal-entry")).toHaveCount(1);
        await capture(page, "journal-mobile.png", true);
        const before = await backup(page);
        await page.reload();
        assert.deepEqual(await backup(page), before);
        await navigate(page, "Tủ phim");
        await page
          .getByRole("searchbox", { name: "Tìm phim", exact: true })
          .fill("khung hinh");
        await expect(page.locator(".film-title")).toHaveText(title);
        await noOverflow(page);
      },
    ),
);

test(
  "the installed St4-scope journal opens a fresh page and records viewing history while offline",
  { timeout: 50000 },
  async (t) =>
    scenario(t, {}, async ({ context, page }) => {
      await openApp(page);
      const title = "Một phim vẫn ở đây khi mất mạng";
      const film = await newFilm(page, { title, duration: 100, rating: 8 });
      await newViewing(page, title, {
        date: "2031-04-12",
        rating: 6,
        notes: "Lần xem được ghi khi có mạng.",
      });
      await page.waitForFunction(
        () => Boolean(navigator.serviceWorker.controller),
        undefined,
        { timeout: 35000 },
      );
      const worker = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        return {
          scope: registration.scope,
          script: navigator.serviceWorker.controller.scriptURL,
        };
      });
      assert.equal(worker.scope, base);
      assert.equal(worker.script, new URL("service-worker.js", base).href);
      const before = await backup(page);
      await context.setOffline(true);
      const reopened = await context.newPage();
      reopened.setDefaultTimeout(10000);
      reopened.setDefaultNavigationTimeout(20000);
      await openApp(reopened);
      assert.equal(await reopened.evaluate(() => navigator.onLine), false);
      assert.deepEqual(await saved(reopened), before);
      await realVisuals(reopened);
      await newViewing(reopened, title, {
        date: "2031-05-02",
        rating: 4,
        notes: "Một trang nhật ký được ghi ngoại tuyến.",
      });
      await reopened.reload({ waitUntil: "domcontentloaded" });
      const after = await backup(reopened);
      const recovered = after.films.find((item) => item.id === film.id);
      assert.equal(recovered.rating, 8);
      assert.equal(recovered.viewings.length, 2);
      assert.ok(
        recovered.viewings.some(
          (entry) =>
            entry.date === "2031-05-02" &&
            entry.notes === "Một trang nhật ký được ghi ngoại tuyến.",
        ),
      );
      await navigate(reopened, "Nhật ký xem");
      await capture(reopened, "journal-offline-desktop.png");
      await context.setOffline(false);
      await reopened.close();
    }),
);

test(
  "removing the selected final genre keeps the filter and visible collection consistent",
  { timeout: 40000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      await newFilm(page, { title: "Hoạt hình A", genre: "Hoạt hình" });
      await newFilm(page, { title: "Tài liệu B", genre: "Tài liệu" });
      const genre = page.getByRole("combobox", {
        name: "Lọc thể loại",
        exact: true,
      });
      await genre.selectOption("Hoạt hình");
      await editFilm(page, "Hoạt hình A", { genre: "Tài liệu" });
      await expect(genre).toHaveValue("all");
      await expect(page.locator(".film-card")).toHaveCount(2);
      await genre.selectOption("Tài liệu");
      await editFilm(page, "Tài liệu B", { genre: "Chính kịch" });
      await expect(genre).toHaveValue("Tài liệu");
      await deleteFilm(page, "Hoạt hình A");
      await expect(genre).toHaveValue("all");
      await expect(page.locator(".film-title")).toHaveText("Tài liệu B");
    }),
);

test(
  "overlong pasted search stays bounded and later navigation remains usable",
  { timeout: 35000 },
  async (t) =>
    scenario(t, {}, async ({ page }) => {
      await openApp(page);
      await newFilm(page, { title: "Một phim tìm được" });
      const input = page.getByRole("searchbox", {
        name: "Tìm phim",
        exact: true,
      });
      await expect(input).toHaveAttribute("maxlength", "500");
      await input.focus();
      await page.keyboard.insertText("a".repeat(501));
      assert.equal((await input.inputValue()).length, 500);
      await input.evaluate((node) => {
        node.value = "a".repeat(499) + "🌿";
        node.dispatchEvent(new Event("input", { bubbles: true }));
      });
      assert.equal((await input.inputValue()).length, 500);
      await input.fill("tim duoc");
      await expect(page.locator(".film-title")).toHaveText("Một phim tìm được");
      await navigate(page, "Nhật ký xem");
      await navigate(page, "Tủ phim");
      await expect(page.locator(".film-title")).toHaveText("Một phim tìm được");
    }),
);
