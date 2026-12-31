/* ماستر تولز — admin access gate.
 *
 * The panel stays hidden until the catalogue backend confirms the admin
 * password. Nothing here is a secret: the password is checked server-side in
 * the Apps Script, which answers with a short-lived session token. Without a
 * valid token the panel does not render and product writes are refused.
 */
(function () {
  const TOKEN_KEY = "el_reda_admin_token";

  const endpoint = () => {
    try { return (typeof SHEETS_SYNC !== "undefined" && SHEETS_SYNC.apiUrl) || ""; }
    catch (_) { return ""; }
  };

  const post = async payload => {
    const url = endpoint();
    if (!url) throw new Error("no endpoint");
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow"
    });
    if (!response.ok) throw new Error("bad response");
    return response.json();
  };

  window.elRedaAdminToken = () => {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch (_) { return ""; }
  };

  window.elRedaAdminGate = {
    requestAccess(openAdmin) {
      const view = document.getElementById("adminView");
      const panel = document.getElementById("adminGate");
      const form = document.getElementById("adminLoginForm");
      const status = document.getElementById("adminGateStatus");
      const button = document.getElementById("adminLoginButton");
      const field = document.getElementById("adminPassword");

      // No gate markup or no endpoint means no panel. Fail closed.
      if (!panel || !form || !field || !status || !endpoint()) {
        if (view) view.hidden = true;
        return;
      }

      if (view) view.hidden = true;
      panel.hidden = false;

      let unlocked = false;
      const unlock = () => {
        if (unlocked) return;
        unlocked = true;
        panel.hidden = true;
        if (view) view.hidden = false;
        openAdmin();
      };

      const saved = window.elRedaAdminToken();
      if (saved) {
        status.textContent = "جارٍ التحقق من الجلسة…";
        post({ action: "verifyToken", token: saved })
          .then(result => {
            if (result && result.ok) { status.textContent = ""; unlock(); }
            else {
              try { sessionStorage.removeItem(TOKEN_KEY); } catch (_) {}
              status.textContent = "";
              field.focus();
            }
          })
          .catch(() => { status.textContent = "تعذر الاتصال بخدمة الكتالوج. حاول مرة أخرى."; });
      }

      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (unlocked) return;
        const password = field.value;
        if (!password) return;
        if (button) button.disabled = true;
        status.textContent = "جارٍ التحقق…";
        try {
          const result = await post({ action: "adminLogin", password });
          if (result && result.ok && result.token) {
            try { sessionStorage.setItem(TOKEN_KEY, result.token); } catch (_) {}
            field.value = "";
            status.textContent = "";
            unlock();
          } else {
            status.textContent = "كلمة المرور غير صحيحة.";
          }
        } catch (error) {
          status.textContent = "تعذر الاتصال بخدمة الكتالوج. حاول مرة أخرى.";
        } finally {
          if (button) button.disabled = false;
        }
      });

      field.focus();
    }
  };
})();
