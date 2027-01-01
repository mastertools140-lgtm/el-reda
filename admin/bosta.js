/* ماستر تولز — شحنات بوسطه من لوحة الإدارة.
   يُحمّل بعد script.js. لا يفعل شيئًا حتى تكون بوسطه مفعّلة على السيرفر. */
(function () {
  var API = (typeof SHEETS_SYNC !== "undefined" && SHEETS_SYNC.apiUrl) || "";
  /* أرقام حالات بوسطه كما ترسلها في الـ webhook (docs.bosta.co) */
  var STATE_TEXT = {
    "created": "تم إنشاء الشحنة لدى بوسطه",
    "10": "تم إنشاء الشحنة لدى بوسطه",
    "11": "في انتظار التوزيع",
    "20": "تم تعيين مندوب التوصيل",
    "21": "تم استلام الشحنة من المتجر",
    "22": "جاري الاستلام من العميل",
    "23": "تم الاستلام من العميل",
    "24": "الشحنة في مخزن بوسطه",
    "25": "تم تجهيز الشحنة",
    "30": "الشحنة في الطريق",
    "40": "جاري استلام الشحنة",
    "41": "تم استلام الشحنة",
    "45": "تم تسليم الطلب",
    "46": "تم إرجاع الشحنة للمتجر",
    "47": "مشكلة في التوصيل — محتاجة متابعة",
    "48": "تم إنهاء الشحنة",
    "49": "تم إلغاء الشحنة",
    "60": "تم الإرجاع للمخزن",
    "100": "الشحنة مفقودة — تواصل مع بوسطه",
    "101": "الشحنة تالفة — تواصل مع بوسطه",
    "102": "قيد التحقيق من بوسطه",
    "103": "محتاجة إجراء منك عند بوسطه",
    "104": "مؤرشفة",
    "105": "معلّقة"
  };
  var PROBLEM = ["47", "100", "101", "102", "103", "105"];

  function token() { try { return sessionStorage.getItem("el_reda_admin_token") || ""; } catch (_) { return ""; } }
  function stateText(code) { return STATE_TEXT[String(code == null ? "" : code).trim()] || ""; }
  function localOrders() { try { return Array.isArray(orders) ? orders : []; } catch (_) { return []; } }
  function persist() { try { write(KEYS.orders, orders); } catch (_) {} }
  function repaint() { try { renderAdminPage(); renderAdminCounts(); } catch (_) {} }

  function post(body) {
    return fetch(API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      redirect: "follow"
    }).then(function (r) { return r.json(); });
  }

  window.bostaStateText = stateText;

  /* سطر الحالة داخل كارت الطلب */
  window.bostaInfoLine = function (o) {
    if (!o) return "";
    var label = stateText(o.bostaState);
    var line = o.trackingNumber
      ? '<p class="bosta-line">بوسطه · تتبع <b dir="ltr">' + esc(o.trackingNumber) + "</b>" + (label ? " · " + esc(label) : "") + "</p>"
      : "";
    var note = o.note ? '<p class="bosta-warn">' + esc(o.note) + "</p>" : "";
    return line + note;
  };

  /* الزر داخل كارت الطلب */
  window.bostaButton = function (o) {
    if (!o) return "";
    if (o.trackingNumber) {
      return '<a class="button button-outline" target="_blank" rel="noopener" href="https://bosta.co/tracking-shipment/?trackingNumber=' +
        encodeURIComponent(o.trackingNumber) + '">تتبع الشحنة</a>';
    }
    return '<button type="button" class="button button-outline" data-bosta-ship="' + esc(o.id) + '">أنشئ شحنة بوسطه</button>';
  };

  function payload(o) {
    var items = Array.isArray(o.items) ? o.items : [];
    var count = items.reduce(function (s, i) { return s + (Number(i.qty) || 0); }, 0);
    return {
      orderId: o.id,
      name: o.name || "",
      phone: o.phone || "",
      governorate: o.governorate || "",
      address: o.address || "",
      total: Number(o.total) || 0,
      cod: Number(o.cod == null ? o.total : o.cod) || 0,
      itemsCount: count || 1,
      note: o.note || ""
    };
  }

  function ship(orderId) {
    var o = localOrders().filter(function (x) { return String(x.id) === String(orderId); })[0];
    if (!o) { toast("الطلب غير موجود في هذا الجهاز"); return; }
    if (o.trackingNumber) { toast("الشحنة اتعملت قبل كده: " + o.trackingNumber); return; }
    if (!token()) { toast("سجّل دخول الإدارة الأول"); return; }

    var suggested = Math.round(Number(o.cod == null ? o.total : o.cod) || 0);
    var typed = window.prompt("مبلغ التحصيل عند التسليم بالجنيه.\nلو العميل دفع بالفعل اكتب 0.", String(suggested));
    if (typed === null) return;
    var cod = Math.round(Number(String(typed).replace(/[^0-9.]/g, "")) || 0);
    if (!(cod >= 0)) { toast("المبلغ غير صحيح"); return; }

    var summary = (o.name || "عميل") + " · " + (o.phone || "بدون رقم") + " · " + (o.governorate || "") +
      "\nتحصيل عند التسليم: " + cod + " ج.م" + (cod === 0 ? " (مدفوع مقدمًا)" : "") +
      "\n\nهنعمل شحنة بوسطه للطلب " + o.id + "؟ كل شحنة بتتحاسب عليها.";
    if (!window.confirm(summary)) return;

    var data = payload(o);
    data.cod = cod;
    post({ action: "createDelivery", token: token(), orderId: o.id, cod: cod, order: data })
      .then(function (res) {
        if (res && res.ok) {
          o.trackingNumber = res.trackingNumber || "";
          o.bostaState = "created";
          o.cod = cod;
          o.note = "";
          persist(); repaint();
          toast("تم إنشاء الشحنة · تتبع " + o.trackingNumber);
          return;
        }
        if (res && res.already && res.trackingNumber) {
          o.trackingNumber = res.trackingNumber; persist(); repaint();
          toast("الشحنة موجودة بالفعل: " + res.trackingNumber);
          return;
        }
        var why = (res && (res.detail || res.error)) || "خطأ غير معروف";
        if (res && res.error === "bosta_disabled") why = "بوسطه لسه مش متشغلة على السيرفر";
        if (res && res.error === "bosta_not_configured") why = "مفتاح بوسطه أو رقم مكان الاستلام ناقص";
        o.note = "تعذر إنشاء شحنة بوسطه: " + why;
        persist(); repaint();
        toast(o.note);
      })
      .catch(function () {
        o.note = "تعذر إنشاء شحنة بوسطه: الشبكة أو السيرفر مش بيرد";
        persist(); repaint();
        toast(o.note);
      });
  }

  /* مزامنة حالات الشحن من الشيت (الويب هوك بيكتب هناك) */
  var _syncing = false;
  function syncStates() {
    if (_syncing || !API || !token()) return;
    var tracked = localOrders().filter(function (o) { return o && o.trackingNumber; });
    if (!tracked.length) return;
    _syncing = true;
    post({ action: "getOrders", token: token(), orderIds: tracked.map(function (o) { return o.id; }) })
      .then(function (res) {
        if (!res || !res.ok || !Array.isArray(res.orders)) return;
        var byId = {};
        res.orders.forEach(function (r) { byId[String(r.orderId)] = r; });
        var changed = false;
        tracked.forEach(function (o) {
          var r = byId[String(o.id)];
          if (!r) return;
          if (r.bostaState && String(r.bostaState) !== String(o.bostaState)) { o.bostaState = String(r.bostaState); changed = true; }
          if (r.status && String(r.status) !== String(o.status)) { o.status = String(r.status); changed = true; }
          if (r.note != null && String(r.note) !== String(o.note || "")) { o.note = String(r.note); changed = true; }
        });
        if (changed) { persist(); repaint(); }
      })
      .catch(function () {})
      .then(function () { _syncing = false; });
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-bosta-ship]");
    if (!b) return;
    e.preventDefault();
    ship(b.getAttribute("data-bosta-ship"));
  });

  setInterval(function () {
    var adminView = document.getElementById("adminView");
    if (adminView && !adminView.hidden) syncStates();
  }, 60000);
})();
