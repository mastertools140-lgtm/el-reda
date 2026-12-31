/**
 * El Reda catalogue backend.
 *
 * Reads and writes the "El Reda Products" spreadsheet (the shop owner's own account).
 * Deployed as a web app: Execute as = Me, Who has access = Anyone.
 *
 * Public read:   GET  <exec-url>?action=products
 * Health check:  GET  <exec-url>?action=ping
 * Admin login:   POST {action:"adminLogin", password:"..."}      -> {ok:true, token:"..."}
 * Check session: POST {action:"verifyToken", token:"..."}        -> {ok:true|false}
 * Write:         POST {action:"upsertProducts", token:"...", products:[...]}
 *
 * The admin password is never stored here. Only its SHA-256 hash is kept, in
 * Script Properties, so this file can be shared and copied safely.
 */

var SHEET_ID = '1clPq1OHbfUNmAW2EeLEMc5UQ0WEpTT2ra5l8IpbXoqs';
var SHEET_NAME = 'products';
var HEADERS = ['id', 'code', 'name', 'price', 'stock', 'unit', 'category', 'description', 'available', 'deleted', 'updatedAt', 'image'];
var SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'products';
  if (action === 'ping') return json({ ok: true, service: 'el-reda-catalogue', version: 1 });
  if (action !== 'products') return json({ ok: false, error: 'unknown action' });
  return json({ ok: true, products: readProducts() });
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json({ ok: false, error: 'bad request' });
  }
  var action = String(body.action || '');
  if (action === 'adminLogin') return adminLogin(body.password);
  if (action === 'verifyToken') return json({ ok: isValidSession(body.token) });
  if (action === 'upsertProducts') {
    if (!isValidSession(body.token)) return json({ ok: false, error: 'unauthorized' });
    return upsertProducts(body.products);
  }
  return json({ ok: false, error: 'unknown action' });
}

/* ---------- admin access ---------- */

function adminLogin(password) {
  if (!password) return json({ ok: false, error: 'missing password' });
  var props = PropertiesService.getScriptProperties();
  var stored = props.getProperty('ADMIN_PASSWORD_SHA256') || '';
  if (!stored) return json({ ok: false, error: 'not configured' });
  var given = sha256Hex(String(password));
  if (!safeEqual(given, stored)) {
    Utilities.sleep(1200);
    return json({ ok: false, error: 'wrong password' });
  }
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('SESSION_' + token, String(Date.now() + SESSION_TTL_MS));
  pruneSessions(props);
  return json({ ok: true, token: token, expiresAt: Date.now() + SESSION_TTL_MS });
}

function isValidSession(token) {
  if (!token) return false;
  var props = PropertiesService.getScriptProperties();
  var expires = Number(props.getProperty('SESSION_' + String(token)) || 0);
  if (!expires || expires < Date.now()) return false;
  return true;
}

function pruneSessions(props) {
  var all = props.getProperties();
  var now = Date.now();
  Object.keys(all).forEach(function (key) {
    if (key.indexOf('SESSION_') !== 0) return;
    if (Number(all[key] || 0) < now) props.deleteProperty(key);
  });
}

function sha256Hex(value) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ---------- catalogue ---------- */

function getSheet() {
  var book = SpreadsheetApp.openById(SHEET_ID);
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readProducts() {
  var sheet = getSheet();
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  var out = [];
  values.forEach(function (row) {
    var product = rowToProduct(row);
    if (product) out.push(product);
  });
  return out;
}

function rowToProduct(row) {
  var id = String(row[0] == null ? '' : row[0]).trim();
  if (!id) return null;
  var priceCell = row[3];
  var price = (priceCell === '' || priceCell == null) ? null : Number(priceCell);
  if (price !== null && !isFinite(price)) price = null;
  var stock = Number(row[4]);
  var updatedAt = Number(row[10]);
  return {
    id: id,
    code: String(row[1] == null ? '' : row[1]).trim(),
    name: String(row[2] == null ? '' : row[2]).trim(),
    price: price,
    stock: isFinite(stock) ? stock : 0,
    unit: String(row[5] == null ? '' : row[5]).trim() || 'قطعة',
    category: String(row[6] == null ? '' : row[6]).trim(),
    description: String(row[7] == null ? '' : row[7]).trim(),
    available: toBool(row[8], true),
    deleted: toBool(row[9], false),
    updatedAt: isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now(),
    image: String(row[11] == null ? '' : row[11]).trim()
  };
}

function toBool(value, fallback) {
  if (value === true || value === false) return value;
  var text = String(value == null ? '' : value).trim().toLowerCase();
  if (!text) return fallback;
  if (['true', '1', 'yes', 'y', 'نعم', 'متاح'].indexOf(text) >= 0) return true;
  if (['false', '0', 'no', 'n', 'لا', 'محذوف'].indexOf(text) >= 0) return false;
  return fallback;
}

function productToRow(product) {
  return [
    String(product.id || ''),
    String(product.code || ''),
    String(product.name || ''),
    product.price == null || product.price === '' ? '' : Number(product.price),
    Number(product.stock || 0),
    String(product.unit || 'قطعة'),
    String(product.category || ''),
    String(product.description || ''),
    product.available !== false,
    !!product.deleted,
    Number(product.updatedAt || Date.now()),
    String(product.image || '')
  ];
}

function upsertProducts(incoming) {
  if (!Array.isArray(incoming)) return json({ ok: false, error: 'products must be an array' });
  var sheet = getSheet();
  var existing = readProducts();
  var byId = {};
  existing.forEach(function (p) { byId[p.id] = p; });
  var touched = 0;
  incoming.forEach(function (raw) {
    if (!raw || !raw.id) return;
    var product = rowToProduct(productToRow(raw));
    if (!product) return;
    byId[product.id] = product;
    touched++;
  });
  var rows = Object.keys(byId).map(function (id) { return productToRow(byId[id]); });
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) sheet.getRange(2, 1, lastRow - 1, HEADERS.length).clearContent();
  if (rows.length) sheet.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
  return json({ ok: true, count: rows.length, touched: touched });
}

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- one-time setup helpers (run from the editor) ---------- */

/** Run once after setting ADMIN_PASSWORD_SHA256 in Project Settings > Script properties. */
function setupSheet() {
  var sheet = getSheet();
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  return 'ok';
}

/** Optional: prints whether a password hash is configured, never the hash itself. */
function checkSetup() {
  var props = PropertiesService.getScriptProperties();
  return {
    passwordConfigured: !!props.getProperty('ADMIN_PASSWORD_SHA256'),
    sheetName: getSheet().getName(),
    productCount: readProducts().length
  };
}
