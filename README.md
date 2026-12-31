# ماستر تولز

Arabic storefront and administration interface for ماستر تولز (عدد وأدوات).

The storefront is a static site: open `index.html`. The admin panel is at `admin/`.

## What is where

| Part | Owner | Notes |
| --- | --- | --- |
| This site (GitHub repo + Pages) | mastertools140-lgtm | Your own copy. The old copy under the previous developer is left untouched. |
| Product catalogue (Google Sheet) | mastertools140@gmail.com | "ماستر تولز Products", tab `products`. |
| Catalogue backend (Apps Script) | mastertools140@gmail.com | Web app bound to that Sheet. Source kept in `apps-script/Code.gs`. |
| Customer accounts and saved orders (Firebase) | previous developer's project `el-reda-3623c` | Unchanged by this copy. See "Known dependency" below. |

## Admin panel

`admin/index.html` does not render until the backend confirms the admin password.

- The password is not in this repository and not in the page source.
- The Apps Script stores only a SHA-256 hash of it, in Script Properties, under `ADMIN_PASSWORD_SHA256`.
- A correct password returns a session token (12 hours) that the panel keeps in `sessionStorage` for that tab. Product writes need the same token.

To change the password: compute the SHA-256 of the new password, update `ADMIN_PASSWORD_SHA256` in the Apps Script's Project Settings, then reload the admin page (old sessions stay valid for up to 12 hours; change the password again later if that matters).

## Catalogue backend

Deployed as a web app: **Execute as: Me**, **Who has access: Anyone**.

| Call | Purpose |
| --- | --- |
| `GET <exec-url>?action=products` | Public product list. This is what customers load. |
| `GET <exec-url>?action=ping` | Health check. |
| `POST {action:"adminLogin", password}` | Returns a session token when the password matches. |
| `POST {action:"verifyToken", token}` | Confirms a session is still valid. |
| `POST {action:"upsertProducts", token, products}` | Writes products. Refused without a valid token. |

Sheet columns, in order: `id, code, name, price, stock, unit, category, description, available, deleted, updatedAt`.

The catalogue starts empty. Products are added from the admin panel, which pushes them to the Sheet.

## Known dependency

Customer sign-in, saved orders and the delivery-QR confirmation still use the Firebase project `el-reda-3623c`, which belongs to the previous developer. This copy does not change that, and removing it would break customer accounts and order tracking. Moving those to an account of your own is a separate job.

## Deploying a change

Commit to this repository. GitHub Pages publishes from the default branch.
