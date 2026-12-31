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
  if (action === 'order') return publicOrderStatus(e.parameter.id);
  if (action === 'bostaWebhook') return handleBostaWebhook(e);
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
  // Bosta calls the webhook with no action field; it carries a tracking number and a state.
  if (!action && (body.trackingNumber || body.businessReference) && body.state) return handleBostaWebhook(e);
  if (action === 'adminLogin') return adminLogin(body.password);
  if (action === 'verifyToken') return json({ ok: isValidSession(body.token) });
  if (action === 'upsertProducts') {
    if (!isValidSession(body.token)) return json({ ok: false, error: 'unauthorized' });
    return upsertProducts(body.products);
  }
  if (action === 'placeOrder') return placeOrder(body.order);
  if (action === 'createDelivery') {
    if (!isValidSession(body.token)) return json({ ok: false, error: 'unauthorized' });
    var target = findOrder(body.orderId);
    if (!target) return json({ ok: false, error: 'order_not_found' });
    return json(createDeliveryForOrder(target));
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

/* =========================================================================
 * Bosta courier integration (Egypt). Built, not switched on.
 *
 * Switch-on steps for the shop owner:
 *   1. Put his Bosta API key in Script Properties as BOSTA_API_KEY.
 *   2. Put the webhook secret in Script Properties as BOSTA_WEBHOOK_SECRET
 *      and paste the webhook URL into the Bosta dashboard:
 *      <exec-url>?action=bostaWebhook&secret=<that secret>
 *   3. Set BOSTA_ENABLED to "true".
 * Nothing here runs while BOSTA_ENABLED is not "true".
 * ========================================================================= */

var BOSTA_BASE = 'https://app.bosta.co/api/v2';
var ORDERS_SHEET = 'orders';
var ORDER_HEADERS = ['orderId', 'createdAt', 'name', 'phone', 'governorate', 'address', 'total', 'cod', 'status', 'trackingNumber', 'bostaState', 'bostaRef', 'updatedAt', 'note'];
var BOSTA_STATE_LABELS = {
  'picked_up': 'تم استلام الطلب من المتجر',
  'in_transit': 'الطلب في الطريق',
  'out_for_delivery': 'الطلب مع مندوب التوصيل',
  'delivered': 'تم تسليم الطلب',
  'returned': 'تم إرجاع الطلب',
  'exception': 'تأخير أو مشكلة في التوصيل',
  'created': 'تم إنشاء الطلب لدى الشركة',
  'awaiting_pickup': 'في انتظار الاستلام من المتجر'
};

function bostaEnabled() {
  return String(PropertiesService.getScriptProperties().getProperty('BOSTA_ENABLED') || '') === 'true';
}

function bostaKey() {
  return PropertiesService.getScriptProperties().getProperty('BOSTA_API_KEY') || '';
}

function bostaConfigured() {
  return !!(bostaKey() && String(PropertiesService.getScriptProperties().getProperty('BOSTA_BUSINESS_LOCATION_ID') || ''));
}

/** Low-level call to Bosta. Returns {ok, status, body}. Never throws. */
function bostaRequest(path, method, payload) {
  var key = bostaKey();
  if (!key) return { ok: false, status: 0, error: 'bosta_api_key_missing' };
  var options = {
    method: method,
    contentType: 'application/json',
    headers: { Authorization: key, Accept: 'application/json' },
    muteHttpExceptions: true
  };
  if (payload) options.payload = JSON.stringify(payload);
  try {
    var response = UrlFetchApp.fetch(BOSTA_BASE + path, options);
    var status = response.getResponseCode();
    var text = response.getContentText();
    var body = null;
    try { body = JSON.parse(text); } catch (e) { body = { raw: text }; }
    return { ok: status >= 200 && status < 300, status: status, body: body };
  } catch (err) {
    return { ok: false, status: 0, error: String(err && err.message || err) };
  }
}

/* ---------- orders sheet ---------- */

function getOrdersSheet() {
  var book = SpreadsheetApp.openById(SHEET_ID);
  var sheet = book.getSheetByName(ORDERS_SHEET);
  if (!sheet) {
    sheet = book.insertSheet(ORDERS_SHEET);
    sheet.appendRow(ORDER_HEADERS);
    sheet.setFrozenRows(1);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(ORDER_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readOrders() {
  var sheet = getOrdersSheet();
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var values = sheet.getRange(2, 1, last - 1, ORDER_HEADERS.length).getValues();
  return values.map(function (row) {
    var o = {};
    ORDER_HEADERS.forEach(function (h, i) { o[h] = row[i]; });
    return o;
  }).filter(function (o) { return o.orderId; });
}

function findOrder(orderId) {
  var id = String(orderId || '').trim();
  if (!id) return null;
  var all = readOrders();
  for (var i = 0; i < all.length; i++) if (String(all[i].orderId) === id) return all[i];
  return null;
}

function writeOrderRow(order) {
  var sheet = getOrdersSheet();
  var last = sheet.getLastRow();
  var values = last < 2 ? [] : sheet.getRange(2, 1, last - 1, ORDER_HEADERS.length).getValues();
  var row = ORDER_HEADERS.map(function (h) { return order[h] == null ? '' : order[h]; });
  var replaced = false;
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0]) === String(order.orderId)) {
      sheet.getRange(i + 2, 1, 1, ORDER_HEADERS.length).setValues([row]);
      replaced = true;
      break;
    }
  }
  if (!replaced) sheet.appendRow(row);
  return true;
}

/* ---------- delivery creation ---------- */

/**
 * Creates the Bosta delivery for one order.
 * Idempotent: an order that already has a tracking number is never sent twice,
 * and a per-order lock stops two retries racing each other.
 */
function createDeliveryForOrder(order) {
  if (!order || !order.orderId) return { ok: false, error: 'missing order' };
  if (order.trackingNumber) return { ok: true, already: true, trackingNumber: order.trackingNumber };
  if (!bostaEnabled()) return { ok: false, error: 'bosta_disabled' };
  if (!bostaConfigured()) return { ok: false, error: 'bosta_not_configured' };

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'busy' };
  try {
    var fresh = findOrder(order.orderId);
    if (fresh && fresh.trackingNumber) return { ok: true, already: true, trackingNumber: fresh.trackingNumber };

    var cod = Number(order.cod || 0);
    var payload = {
      type: cod > 0 ? 15 : 10,                       // 15 = cash collection, 10 = plain delivery
      businessReference: String(order.orderId),
      receiver: {
        firstName: String(order.name || 'عميل'),
        lastName: '',
        phone: String(order.phone || '')
      },
      dropOffAddress: {
        firstLine: String(order.address || ''),
        city: String(order.governorate || '')
      },
      specs: {
        packageType: 'SMALL',
        packageDetails: { description: 'طلب ' + String(order.orderId), itemsCount: Number(order.itemsCount || 1) }
      },
      notes: String(order.note || '')
    };
    if (cod > 0) payload.cod = cod;

    var result = bostaRequest('/deliveries?apiVersion=1', 'post', payload);
    var data = (result.body && (result.body.data || result.body)) || {};
    var tracking = data.trackingNumber || (data.data && data.data.trackingNumber) || '';

    if (!result.ok || !tracking) {
      // Keep the failure on the order so the shop can retry by hand, and say why.
      var why = (result.body && (result.body.message || result.body.error)) || result.error || ('HTTP ' + result.status);
      order.status = order.status || 'جديد';
      order.note = 'تعذر إنشاء شحنة بوسطة: ' + String(why).slice(0, 180);
      order.updatedAt = new Date().toISOString();
      writeOrderRow(order);
      return { ok: false, error: 'bosta_rejected', detail: String(why) };
    }

    order.trackingNumber = tracking;
    order.bostaRef = data._id || '';
    order.bostaState = 'created';
    order.status = 'تم إنشاء شحنة بوسطة';
    order.updatedAt = new Date().toISOString();
    order.note = '';
    writeOrderRow(order);
    return { ok: true, trackingNumber: tracking, trackingUrl: bostaTrackingUrl(tracking) };
  } finally {
    lock.releaseLock();
  }
}

function bostaTrackingUrl(trackingNumber) {
  return 'https://bosta.co/tracking-shipment/?trackingNumber=' + encodeURIComponent(String(trackingNumber || ''));
}

/* ---------- webhook ---------- */

function handleBostaWebhook(e) {
  var props = PropertiesService.getScriptProperties();
  var expected = props.getProperty('BOSTA_WEBHOOK_SECRET') || '';
  var given = (e && e.parameter && e.parameter.secret) || '';
  if (!expected || !safeEqual(String(given), String(expected))) {
    return json({ ok: false, error: 'unauthorized' });
  }
  var body = {};
  try { body = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (err) { return json({ ok: false, error: 'bad request' }); }

  var tracking = body.trackingNumber || (body.data && body.data.trackingNumber) || '';
  var reference = body.businessReference || (body.data && body.data.businessReference) || '';
  var stateObj = body.state || (body.data && body.data.state) || {};
  var stateCode = String(stateObj.code || stateObj.value || body.stateCode || '').toLowerCase();

  var order = reference ? findOrder(reference) : null;
  if (!order && tracking) {
    var all = readOrders();
    for (var i = 0; i < all.length; i++) if (String(all[i].trackingNumber) === String(tracking)) { order = all[i]; break; }
  }
  if (!order) return json({ ok: true, matched: false });

  order.bostaState = stateCode || order.bostaState;
  order.trackingNumber = tracking || order.trackingNumber;
  order.status = BOSTA_STATE_LABELS[stateCode] || order.status;
  order.updatedAt = new Date().toISOString();
  writeOrderRow(order);
  return json({ ok: true, matched: true, orderId: order.orderId, state: order.bostaState });
}

/* ---------- public order status for the customer page ---------- */

function publicOrderStatus(orderId) {
  var order = findOrder(orderId);
  if (!order) return json({ ok: false, error: 'not_found' });
  return json({
    ok: true,
    orderId: order.orderId,
    status: order.status || '',
    trackingNumber: order.trackingNumber || '',
    trackingUrl: order.trackingNumber ? bostaTrackingUrl(order.trackingNumber) : '',
    updatedAt: order.updatedAt || ''
  });
}

/* ---------- order intake ---------- */

/**
 * Records a customer order. It never creates a courier shipment on its own:
 * a delivery costs the shop money, so it is created from the admin panel
 * (action createDelivery) or automatically only when BOSTA_AUTO_CREATE is "true".
 */
function placeOrder(order) {
  if (!order || !order.orderId) return json({ ok: false, error: 'missing order id' });
  var id = String(order.orderId).trim();
  var existing = findOrder(id);
  if (existing) return json({ ok: true, duplicate: true, orderId: id, status: existing.status || '' });

  var record = {
    orderId: id,
    createdAt: new Date().toISOString(),
    name: String(order.name || '').slice(0, 120),
    phone: String(order.phone || '').replace(/[^0-9+]/g, '').slice(0, 20),
    governorate: String(order.governorate || '').slice(0, 60),
    address: String(order.address || '').slice(0, 300),
    total: Number(order.total || 0),
    cod: order.cod === false ? 0 : Number(order.total || 0),
    status: 'جديد',
    trackingNumber: '',
    bostaState: '',
    bostaRef: '',
    updatedAt: new Date().toISOString(),
    note: ''
  };
  if (!record.phone) return json({ ok: false, error: 'phone_required' });
  writeOrderRow(record);

  if (bostaEnabled() && bostaConfigured() && String(PropertiesService.getScriptProperties().getProperty('BOSTA_AUTO_CREATE') || '') === 'true') {
    var result = createDeliveryForOrder(record);
    return json({ ok: true, orderId: id, delivery: result });
  }
  return json({ ok: true, orderId: id });
}
