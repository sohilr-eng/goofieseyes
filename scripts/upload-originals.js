/**
 * Uploads what the shop delivers to the private Blob store, then records it in
 * content/data/deliverables.json. A product missing from that file falls back
 * to being sent by hand, so it is safe to run this with originals still missing.
 *
 *   node scripts/upload-originals.js
 *
 * Put a new original anywhere under D:\photography\prints, named after its
 * camera file (IMG_3850.jpg sells as img-3850.webp), and run this again. Looks
 * are the zips in D:\ASSETS\Looks\downloads, listed in content/data/looks.json.
 *
 * Reads BLOB_READ_WRITE_TOKEN from .env.local (`vercel env pull` writes it).
 */

const fs   = require('fs');
const path = require('path');
const { put, head } = require('@vercel/blob');

const ROOT      = path.join(__dirname, '..');
const DATA      = path.join(ROOT, 'content', 'data');
const PRINTS_IN = process.env.ORIGINALS_DIR || 'D:\\photography\\prints';
const LOOKS_IN  = process.env.LOOKS_DIR || 'D:\\ASSETS\\Looks\\downloads';

function loadEnv() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return;
  const file = path.join(ROOT, '.env.local');
  if (!fs.existsSync(file)) return;
  const match = fs.readFileSync(file, 'utf8').match(/^BLOB_READ_WRITE_TOKEN="?([^"\r\n]+)"?/m);
  if (match) process.env.BLOB_READ_WRITE_TOKEN = match[1];
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

// img-4287-1778687843535.webp and IMG_4287.jpg are the same photograph: the
// admin portal lowercases names and adds a timestamp when a name repeats.
function photoKey(name) {
  return path.parse(name).name.toLowerCase().replace(/_/g, '-').replace(/-\d{10,}$/, '');
}

async function sameSize(pathname, size) {
  try {
    return (await head(pathname)).size === size;
  } catch {
    return false;
  }
}

async function upload(file, pathname) {
  const size = fs.statSync(file).size;
  if (await sameSize(pathname, size)) {
    console.log(`  unchanged  ${pathname}`);
    return;
  }
  await put(pathname, fs.createReadStream(file), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    multipart: size > 5 * 1024 * 1024
  });
  console.log(`  uploaded   ${pathname} (${(size / 1048576).toFixed(1)} MB)`);
}

async function main() {
  loadEnv();
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN not found. Run `vercel env pull .env.local` first.');
  }

  const prints = JSON.parse(fs.readFileSync(path.join(DATA, 'prints.json'), 'utf8')).prints || [];
  const looks  = JSON.parse(fs.readFileSync(path.join(DATA, 'looks.json'), 'utf8')).looks || [];

  const originals = new Map();
  for (const file of walk(PRINTS_IN)) {
    if (/\.(jpe?g|tiff?|png)$/i.test(file)) originals.set(photoKey(file), file);
  }

  const manifest = { prints: {}, looks: {} };
  const missing = [];

  console.log('Prints');
  for (const print of prints) {
    const file = originals.get(photoKey(print.filename));
    if (!file) { missing.push(print.filename); continue; }
    const pathname = `prints/${path.basename(file)}`;
    await upload(file, pathname);
    manifest.prints[print.filename] = pathname;
  }

  console.log('Looks');
  for (const look of looks) {
    const file = path.join(LOOKS_IN, look.file);
    if (!fs.existsSync(file)) { missing.push(look.file); continue; }
    const pathname = `looks/${look.file}`;
    await upload(file, pathname);
    manifest.looks[look.id] = pathname;
  }

  fs.writeFileSync(path.join(DATA, 'deliverables.json'), JSON.stringify(manifest, null, 2) + '\n');

  console.log(`\nDelivering automatically: ${Object.keys(manifest.prints).length} prints, ${Object.keys(manifest.looks).length} looks.`);
  if (missing.length) {
    console.log(`No file found, so sent by hand: ${missing.join(', ')}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
