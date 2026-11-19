/**
 * Instant delivery of paid files, free looks and anything else sold as a file.
 *
 * The files sit in a private Blob store. scripts/upload-originals.js puts them
 * there and records what it uploaded in content/data/deliverables.json, so a
 * product is only delivered automatically once its file really exists.
 *
 * The link is presigned rather than served by a function: Vercel Functions cap
 * a response at 4.5 MB and the originals run to about 25 MB. The buyer's browser
 * talks straight to the store and the signature is what lets it in.
 *
 * On Vercel the SDK authenticates with OIDC or BLOB_READ_WRITE_TOKEN, both of
 * which arrive when the store is connected to the project.
 */

const fs   = require('fs');
const path = require('path');
const { issueSignedToken, presignUrl } = require('@vercel/blob');

// Blob caps a signed token at 7 days. A minute under it, so the request can't
// land past the cap by the time it arrives.
const LINK_DAYS = 7;
const LINK_LIFETIME_MS = LINK_DAYS * 24 * 60 * 60 * 1000 - 60 * 1000;

function loadDeliverables() {
  const file = path.join(__dirname, '..', 'content', 'data', 'deliverables.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error('Could not read deliverables.json:', err.message);
    return {};
  }
}

// The stored pathname for a product, or null if it has to be sent by hand.
function deliverableFor(kind, productId) {
  const group = loadDeliverables()[kind] || {};
  return group[productId] || null;
}

async function downloadLink(pathname) {
  const validUntil = Date.now() + LINK_LIFETIME_MS;
  const token = await issueSignedToken({ pathname, operations: ['get'], validUntil });
  const { presignedUrl } = await presignUrl(token, {
    operation: 'get',
    pathname,
    access: 'private',
    validUntil
  });
  return presignedUrl;
}

module.exports = { LINK_DAYS, deliverableFor, downloadLink };
