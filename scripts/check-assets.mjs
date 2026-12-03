import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { catalogue, photoCredits } from '../src/catalog.js';

const manifest = JSON.parse(await readFile('LICENSES/photos/manifest.json', 'utf8'));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
let checked = 0;
async function unchanged(file, expectedHash, expectedBytes) {
  const bytes = await readFile(file);
  assert.equal(hash(bytes), expectedHash, `Changed original asset: ${file}`);
  if (expectedBytes !== undefined) assert.equal(bytes.length, expectedBytes, file);
  checked++;
}
assert.deepEqual(catalogue.map((film) => film.id).sort(), ['bunny', 'sintel', 'spring', 'steel']);
assert.equal(photoCredits.length, 4);
for (const image of manifest.images) {
  await unchanged('public/media/' + image.file, image.sha256, image.bytes);
  const film = catalogue.find((entry) => entry.id === image.filmId);
  const credit = photoCredits.find((entry) => entry.title === film.title);
  assert.equal(film.image, './media/' + image.file);
  assert.equal(film.sourceUrl, image.sourcePage);
  assert.ok(credit.author.includes(image.attribution));
  assert.equal(credit.licenseUrl, image.licenseUrl);
  assert.equal(credit.license, image.licenseId);
  assert.ok(Number.isInteger(film.duration) && film.duration > 0);
  assert.ok(film.credit.includes(image.licenseId));
}
for (const font of manifest.fonts) {
  await unchanged('public/fonts/' + font.file.split('/').pop(), font.sha256, font.bytes);
  const notice = 'LICENSES/fonts/' + font.licenseFile.split('/').pop();
  await unchanged(notice, font.licenseSha256);
  assert.match(await readFile(notice, 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
}
const css = await readFile('src/fonts.css', 'utf8');
assert.ok(!/https?:\/\//.test(css), 'Fonts must remain self-hosted');
for (const font of manifest.fonts)
  assert.ok(css.includes('../fonts/' + font.file.split('/').pop()));
assert.equal(catalogue.find((film) => film.id === 'spring').hero, './media/spring-cover.webp');
console.log(`Verified ${checked} unchanged image/font/license files, four sourced film entries and self-hosted font paths.`);
