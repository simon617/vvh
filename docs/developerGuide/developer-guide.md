# VVH Website Revamp — Developer Guide

> **Project:** Vision Values Holdings Limited (HKEX: 862) — corporate website revamp
> **Stack:** Node 24 · Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Prisma (SQLite) · next-intl 4 · TipTap · Vitest · Docker
> **Repo:** https://github.com/simon617/vvh
> **Docs:** `docs/` contains the phase plans (PRD, phase-1…phase-4), checklists, task lists and this guide.
> **CI:** Node.js 24 with npm 11; runs `npm run lint`, `npm test`, `npm run build` and `npm run typecheck`.

---

## 1. What This Document Is

This is the **orientation guide** for any developer who needs to work on this codebase. It explains:

1. The **purpose of every folder** and what files belong where (for future enhancement/modification).
2. The **purpose of each file** and how files **link to one another**.
3. The **data flow** through the app (DB → server → page → client → API → DB).
4. **Important conventions / rules / gotchas** that a developer must know before changing code.

---

## 2. High-Level Architecture

```
┌─────────────────────────────┐
│  next-intl proxy             │  src/proxy.ts
│  - locale routing /en /zh    │  - sets x-pathname header
│  - guards /admin (JWT cookie)│
└──────────────┬──────────────┘
               ▼
┌────────────────────────────────────────────┐
│  App Router  src/app                        │
│  Root layout (font + globals.css)           │
│  └─ [locale]/layout.tsx  (public shell:     │
│       Header, Sidebar, Footer)              │
│     ├─ page.tsx  + 10 public page routes    │
│     │   (server components, DB-driven)      │
│     └─ admin/layout.tsx  (auth + AdminNav)  │
│         ├─ admin/pages, [slug], settings,   │
│         │  change-password, dashboard       │
│  └─ api/*   (REST endpoints, JWT-guarded)   │
│  └─ uploads/[...path]  (serves UPLOAD_DIR)  │
└──────────────┬──────────────┘
               ▼
┌────────────────────────────────────────────┐
│  Data layer  src/lib                        │
│  - pure helpers: navigation, placeholders,  │
│    directors, key-value, report-rows        │
│  - server-only DB access: page-content,     │
│    site-settings, auth, pages               │
│  - singleton Prisma client  src/lib/prisma   │
└──────────────┬──────────────┘
               ▼
┌────────────────────────────────────────────┐
│  Database  prisma/schema.prisma (SQLite)    │
│  AdminUser · Page · PageContent · Report ·  │
│  Announcement · SiteSetting                 │
└────────────────────────────────────────────┘
```

### Core data flow (public page render)

1. Browser requests `/en/financial-reports`.
2. `src/proxy.ts` (Next.js 16's renamed `middleware.ts`) runs next-intl middleware (locale), sets `x-pathname`, passes through.
3. `src/app/[locale]/financial-reports/page.tsx` (server component) calls
   `getPageData("financial-reports", locale)` from `src/lib/pages.ts`.
4. `pages.ts` loads the placeholder (from `src/lib/placeholders.ts`) as a fallback, then reads the
   `PageContent` row via `src/lib/page-content.ts` (→ Prisma).
   - Published row → DB content (`isDbContent: true`).
   - No row / unpublished → placeholder (`isDbContent: false`).
5. The page renders a layout component (`TemplateShell`, `ReportsTable`, `HomeTemplate`, …) with that data.
6. `generateMetadata()` (same module) exposes SEO from the DB/placeholder.

### Core data flow (admin edit)

1. Admin saves in `PageEditor` (or `KeyValueEditor`/`ReportsEditor`) → `PUT /api/pages/[slug]`.
2. The route (`src/app/api/pages/[slug]/route.ts`) checks `getSession()` (JWT), validates the body
   (`src/lib/page-content-validation.ts`), and calls `upsertPageContent` (`src/lib/page-content.ts`).
3. Row is upserted for that `(pageId, locale)` — EN and ZH are independent rows.
4. Public pages now render the saved content (step 3 of previous flow).

---

## 3. Directory Map — What Goes Where

### 3.1 Top-level folders

| Path | Purpose | What to put there / rules |
|------|---------|---------------------------|
| `src/` | All application source code. | Everything except DB migrations, ops scripts and docs. |
| `docs/` | PRD, phase plans, checklists, task lists, developer guide. | Update task lists when you change code (see §9.5). |
| `prisma/` | Database schema, migrations, seed. | Schema changes → new migration via `npm run db:migrate`. |
| `scripts/` | One-off Node/TS operational scripts (CLI). | Run with `tsx`. Do not import Next.js server-only modules here. |
| `messages/` | i18n translation files (`en.json`, `zh.json`). | Add a key to BOTH files whenever you add a new label. |
| `public/` | Build-time static assets served as-is (e.g. `/logo.svg`). | Logos, favicons, static PDFs you want bundled at build time. |
| `uploads/` | Runtime-uploaded files (images, report PDFs). **Not** served by Next static — served by the `/uploads/[...path]` route handler. | Header images, logos, report PDFs. Persisted by Compose mounts. |
| `.github/` | Skills / repo conventions used by agents. | Read `.github/skills/tdd` + `nextjs-developer` before adding feature code. |
| `backups/` | Created at runtime by `npm run backup`. | Ignore in git. |

### 3.2 `src/app` — routes (App Router)

| Path | Purpose |
|------|---------|
| `src/app/layout.tsx` | Root layout — loads global font + `globals.css`. |
| `src/app/globals.css` | Tailwind 4 import, CSS-first theme tokens, typography plugin, and custom component classes (`.director-cards`, buttons). |
| `src/app/not-found.tsx` | Global 404 fallback (English) — phase-4 localized 404 lives at `src/app/[locale]/not-found.tsx`. |
| `src/app/[locale]/` | Everything locale-scoped lives here. Public routes: `page.tsx` (home) + 9 section pages. |
| `src/app/[locale]/layout.tsx` | Public shell — Header, Sidebar, Footer, `NextIntlClientProvider`. |
| `src/app/[locale]/admin/` | Admin area (see §4.7). |
| `src/app/api/*` | REST endpoints (see §4.5). Auth-protected individually with `getSession()`. |
| `src/app/uploads/[...path]/route.ts` | Serves files from `UPLOAD_DIR`, path-traversal guarded. |
| `src/app/sitemap.xml/route.ts` · `src/app/robots.txt/route.ts` | SEO routes (Phase 4) — dynamic sitemap + robots.txt (see §4.6). |

**Rule:** new public pages go under `src/app/[locale]/<slug>/` as Server Components by default.
**Rule:** `/api` and `/uploads` are **not** locale-prefixed.
### 3.3 `src/components` — reusable UI

| Path | Purpose | Put here |
|------|---------|----------|
| `src/components/layout/` | Public-site layout/presentation components (Header, Footer, Sidebar, TemplateShell, HomeTemplate, ReportsTable, DirectorCards, Breadcrumb, ContactForm, Logo, LanguageSwitcher, MobileMenu*, ContentWithSidebar). | Components rendered on the **public** site inside the `[locale]` layout. |
| `src/components/admin/` | CMS editor/form components (PageEditor, TipTapEditor, KeyValueEditor, ReportsEditor, LocaleTabs, ImageUploader, SettingsForm). | Components rendered inside the **admin** layout. |

**Rule:** client components start with `"use client"`. Server components (async functions) stay default.

### 3.4 `src/lib` — data access & pure helpers

| File | Kind | Purpose | Links to |
|------|------|---------|----------|
| `prisma.ts` | server singleton | Global Prisma 7 client with the better-sqlite3 driver adapter. Relative SQLite URLs are resolved against `prisma/` to preserve the existing DB path. | Imported by DB-access libs, routes and operational scripts. |
| `auth.ts` | server | JWT + bcrypt: `getSession`, `hashPassword`, `comparePassword`, `adminExists`, `createAdminUser`, `validateAdmin`, `changePassword`. | Auth routes, admin layout, dashboard. |
| `page-content.ts` | server | CRUD for `Page`/`PageContent`: `getPageContent`, `getPageBySlug`, `upsertPageContent`, `listPagesWithContent`, `getRecentPageActivity`. | Public `getPageData`, `/api/pages*`, admin pages listing + dashboard. |
| `page-content-validation.ts` | pure | Validates PUT body shape. Kept **out** of the route (Next requires route files to export only HTTP handlers). | `/api/pages/[slug]`. |
| `site-settings.ts` | server | Global settings (`getSiteSetting`, `setSiteSetting`, `getSiteSettings`). | `/api/settings`, admin settings page. |
| `pages.ts` | server | `getPageData(slug, locale)` → `PagePlaceholder` with DB/placeholder resolution + `isDbContent`. | Every public page. |
| `placeholders.ts` | pure | Static default content for the **9 CMS pages** × 2 locales (the "until migrated" fallback) — **single source** for default content. `announcements` is **intentionally absent** (Datalink iframe page — no placeholder). The 3 report pages' default rows are stored here as a JSON report envelope (via `buildReportContent`). | `pages.ts`, seed, tests. |
| `navigation.ts` | pure | `NAV_SLUGS`, nav groups, labels (DRY source-of-truth for slugs). | All layouts, placeholders, seed. |
| `announcements.ts` | pure | HKEX Datalink iframe URL builder. | Announcements page. |
| `directors.ts` | pure | Director names/categories/bios (fallback data). | Board page (fallback) + seed (→ CMS cards). |
| `breadcrumbs.ts` | pure | Breadcrumb item resolution. | `Breadcrumb` component. |
| `key-value.ts` | pure | Parse/build the `<table>` HTML used by the **corporate-details** key-value editor. `decodeEntities()` decodes in a **single pass**, so a decode-result is never re-decoded (`&amp;lt;` → `&lt;`, not `<`) — this is the CodeQL `js/double-escaping` fix; keep it that way. | `KeyValueEditor`, tests. |
| `report-rows.ts` | pure | JSON envelope (`{"__type":"reports","rows":[...]}`) stored in `contentHtml` for report pages; parse/serialize. | `placeholders.ts` (builds placeholder envelope), `ReportsEditor`, report public pages, seed. |
| `email.ts` | server | Nodemailer transport + `sendContactEmail()` for the public contact form (SMTP env: `SMTP_HOST/PORT/RECIPIENT` with `SMTP_USER/PASS` fallback, decision D10). | `/api/contact/send`. |
| `uploads.ts` | pure | Upload validation/path helpers (images + documents), `resolveUploadPath`, `sanitizeFilename`, `getUploadUrl`. | Upload routes, `/uploads` serving, `logo.ts`. |
| `logo.ts` | pure | Logo file-path + write helpers. | `/api/logo`, tests. |

**Rule:** `src/lib` modules that touch `prisma`/`next/headers` are **server-only** — never import them
into a client component; call `/api` instead. Pure modules (no server imports) are safe anywhere.

### 3.5 `src/test` — test utilities

| File | Purpose |
|------|---------|
| `setup.ts` | Vitest global setup (`jest-dom` matchers). |
| `utils.tsx` | `renderWithLocale()` — wraps a component in `NextIntlClientProvider` with EN or ZH messages. Use this in all component tests that use i18n. |
| `smoke.test.tsx` | Verifies the test harness works. |

### 3.6 `src` misc

| File | Purpose |
|------|---------|
| `i18n.ts` | next-intl config: locales `['en','zh']`, loads `messages/<locale>.json`. |
| `proxy.ts` | Next.js 16's `middleware.ts` convention (renamed): next-intl proxy + admin JWT cookie guard + `x-pathname` header. Exports `proxy()` + `config.matcher`. |
| `global.d.ts` | CSS module type shim. |

### 3.7 Config / root files

| File | Purpose |
|------|---------|
| `next.config.mjs` | ESM Next config: next-intl plugin, `output: "standalone"`, images unoptimized. |
| `prisma.config.ts` | Prisma 7 CLI config: schema, migration path, seed command and `DATABASE_URL`. Loads `.env` explicitly. |
| `package.json` | Scripts and ESM package mode. Prisma seed config lives in `prisma.config.ts`. See §6. |
| `tsconfig.json` | `@/*` → `src/*` path alias. Always import via `@/...`, never relative for cross-folder. |
| `postcss.config.cjs` | Tailwind 4 PostCSS integration via `@tailwindcss/postcss`. |
| `vitest.config.mts` | Vitest config (jsdom, React plugin, alias, includes `src/**/*.test.{ts,tsx}`). |
| `eslint.config.mjs` | **ESLint flat config** (Next.js 16). Spreads `eslint-config-next/core-web-vitals` (which already wires `@typescript-eslint/parser` for `**/*.ts(x)`) + ignores for generated folders; pins `react-hooks/set-state-in-effect` to `warn`. |
| `.env` / `.env.example` | Environment variables (see §7). |
| `docker-compose.yml` / `Dockerfile` | Local Docker build; Compose bind-mounts `prisma/data/` and `uploads/` from the host. |
| `docker-compose.prod.yml` | Production image configuration; uses the named `vvh_sqlite-data` database volume and a host `uploads/` directory. |
| `.nvmrc` / `.node-version` | Node.js 24 development version. |
| `tools/` | PowerShell download scripts (live-site PDFs) + catalog source for `import:content`. |

### 3.8 `scripts` — operational CLI scripts

| File | Purpose | Links to |
|------|---------|----------|
| `backup.ts` | Archive SQLite + uploads. | `npm run backup`. |
| `reset-password.ts` | CLI admin password reset (bcrypt 12). | `npm run reset-password`. |
| `import-report-rows.ts` | **Report-PDF import.** Matches `scripts/report-catalog.ts` against PDFs on disk in `uploads/reports/{en,zh}/`, then upserts the report JSON envelope into `page_contents.contentHtml` for `financial-reports` / `esg-reports`. Only rows with an actual file are created; missing catalog entries are reported. Idempotent. Filename matching is **tolerant** (`canonicalName`): lowercase, ignores a CMS-upload `<epochMs>-` prefix, treats separators as equivalent — so both raw downloads and files uploaded via `POST /api/upload/pdf` import. | `npm run import:content`; uses `report-rows.buildReportContent` + Prisma. |
| `report-catalog.ts` | **Catalog** of every Financial/ESG report PDF (96 entries: date/title/file per locale) — generated from the four `tools/*.ps1` download scripts so the import knows each file's display title/date/URL. | `import-report-rows.ts`. Regenerate if the download scripts gain/change entries. |
---

## 4. Routes, Public Pages, Admin, API — File-by-File

### 4.1 Internationalization & middleware

- **`src/i18n.ts`** — declares `locales = ['en', 'zh']`, `defaultLocale = 'en'`. Loads the matching
  `messages/<locale>.json`. Any unknown locale → `notFound()`.
- **`src/proxy.ts`** (was `src/middleware.ts` before Next.js 16) — 
  1. Skips `_next`, `api`, `images`, `favicon.ico`, any path with a dot.
  2. For `/admin/*` (after stripping the locale prefix): allows `login` & `setup`; otherwise requires the
     JWT cookie `token` (presence check only), else redirects to `/{locale}/admin/login?redirect=...`.
  3. Runs next-intl locale middleware for everything else.
  4. Adds the **`x-pathname`** header so server components can read the original path (used by
     `Breadcrumb` and the admin layout's auth-page detection).
  - ⚠️ **The middleware does NOT validate the JWT** and does NOT run for `/api/*`. Every API route must
    call `getSession()` itself.

### 4.2 Public pages (`src/app/[locale]/`)

Each public page is an async Server Component that:
1. Exports `generateMetadata()` (SEO from `getPageData`).
2. Calls `getPageData(slug, locale)`; `notFound()` when `null` (unknown slug).
3. Renders a layout component with the resolved data.

| Page | route | Renders |
|------|-------|---------|
| Home | `page.tsx` | `HomeTemplate` (hero + metrics + reports sections). |
| Board of Directors | `board-of-directors/` | `TemplateShell` + `DirectorCards` (fallback) OR raw CMS content rendered as `.director-cards` grid when DB content present. |
| Corporate Details | `corporate-details/` | `ContentWithSidebar` (renders `contentHtml` — a key/value table when edited via CMS). |
| Corporate Governance | `corporate-governance/` | `ContentWithSidebar` (rich text + PDF links). |
| Lost Share Certificates | `lost-share-certificates/` | `ContentWithSidebar`. |
| Announcements | `announcements/` | `TemplateShell` + Datalink iframe (`getAnnouncementsUrl`) — **static page, NOT CMS-editable** (no placeholder, no `page_contents` row — removed from `/admin/pages`). |
| Financial Reports | `financial-reports/` | `TemplateShell` + `ReportsTable` (rows via `getReportRows` from DB or placeholder envelope). |
| ESG Reports | `esg-reports/` | `TemplateShell` + `ReportsTable`. |
| Corporate Communications | `corporate-communications/` | `TemplateShell` + `ReportsTable`. |
| Contact | `contact/` | `TemplateShell` + `ContactForm`. |

> **Note:** report pages keep their i18n-hook usage inside a private sync `*View` component because
> `useTranslations` can only run while rendering (inside the provider). The async page fetches data,
> then returns `<View ...>` which calls `useTranslations` during render.
### 4.3 Public layout/presentation components (`src/components/layout/`)

| File | Purpose | Links |
|------|---------|-------|
| `Header.tsx` | Top header (Logo + LanguageSwitcher + MobileMenuToggle). | `[locale]/layout.tsx`. |
| `Footer.tsx` | Footer with copyright (i18n). | `[locale]/layout.tsx`. |
| `Sidebar.tsx` | Left nav (client, uses `getNavGroups`). | `[locale]/layout.tsx`. |
| `Logo.tsx` | Renders `/logo.svg`; custodian of the "logo path" contract. | Header; `/api/logo` writes the file it loads. |
| `LanguageSwitcher.tsx` | EN⇄ZH toggle. | Header. |
| `MobileMenuToggle.tsx` / `MobileMenu.tsx` | Mobile nav hamburger + panel. | Header. |
| `TemplateShell.tsx` | Inner-page hero (image or gradient) + breadcrumb + children. | Most public pages. |
| `HomeTemplate.tsx` | Home hero + key metrics + latest reports section. | `/en`. |
| `ContentWithSidebar.tsx` | Rich-text page shell (hero + breadcrumb + content). Reads `getPageData`; renders `contentHtml`. | corporate/governance/lost-share pages. |
| `ReportsTable.tsx` | Sortable + paginated Date/Document table (client). | The 3 report pages. |
| `DirectorCards.tsx` | Interactive director card grid (client, expandable bios) — **fallback** before CMS content exists. | Board page (only when `isDbContent === false`). |
| `Breadcrumb.tsx` | Breadcrumb from `x-pathname` + `getBreadcrumbItems`. | TemplateShell/ContentWithSidebar. |
| `ContactForm.tsx` | Contact form with client-side validation + SMTP submit (POST `/api/contact/send`; honeypot `company_website`; sending/success/error states). | Contact page. |

### 4.4 Admin components (`src/components/admin/`)

| File | Purpose | Links |
|------|---------|-------|
| `PageEditor.tsx` | Bilingual editor page controller. Holds EN/ZH drafts, dirty state, publish toggles, Save (PUT). **Chooses the content editor per slug** via `PAGE_EDITOR_TYPES` (`wysiwyg` | `keyvalue` | `reports`). | Admin `pages/[slug]` page; renders the editors below. |
| `TipTapEditor.tsx` | Limited WYSIWYG (bold/italic/paragraph/heading/link/subscript/superscript; link auto `rel=noopener` `target=_blank`). | `PageEditor` (default). |
| `KeyValueEditor.tsx` | Row editor (Label/Value) that reads/writes the `<table>` HTML via `key-value.ts`. | `PageEditor` for `corporate-details`. |
| `ReportsEditor.tsx` | Row editor (Date/Document/PDF upload) using `report-rows.ts`; uploads via `/api/upload/pdf`. Rows can be **moved up/down** (reorder) and removing a row **deletes its PDF** server-side (`DELETE /api/upload/pdf?path=…`, best-effort). | `PageEditor` for the 3 report pages. |
| `LocaleTabs.tsx` | EN/ZH tab switch via `?tab=en|zh` URL param (with unsaved-changes guard). | `PageEditor`. |
| `ImageUploader.tsx` | File picker + client validation + preview; POST to a configurable endpoint. | `PageEditor` (hero), `SettingsForm` (logo). |
| `SettingsForm.tsx` | Admin settings form (site_name, GA4, logo). Uses i18n namespace `admin.settingsForm`. | `/admin/settings` page. |
### 4.5 API routes (`src/app/api/`)

All API routes guard themselves with `requireSession()` (a `{session, error}` result — 401
`Unauthorized` when absent; see `src/lib/auth.ts`). Middleware does not cover `/api/*`.

| Route | File | Method(s) | Purpose |
|-------|------|-----------|---------|
| `/api/auth/login` | `auth/login/route.ts` | POST | Validates credentials, sets `token` httpOnly cookie (24h). |
| `/api/auth/logout` | `auth/logout/route.ts` | POST | Clears the cookie. |
| `/api/auth/me` | `auth/me/route.ts` | GET | Returns the current session user. |
| `/api/auth/setup` | `auth/setup/route.ts` | POST/HEAD | First-run admin account creation (409 if exists). |
| `/api/auth/change-password` | `auth/change-password/route.ts` | POST | Verifies current password, writes new bcrypt hash. |
| `/api/pages` | `pages/route.ts` | GET | Lists pages (+ per-locale status) for the admin listing. |
| `/api/pages/[slug]` | `pages/[slug]/route.ts` | GET/PUT | Read / upsert page content for one slug. Body validated by `page-content-validation.ts`. |
| `/api/settings` | `settings/route.ts` | GET/PUT | Reads / saves global `site_name`, `ga4_tracking_id` (locale `null`). |
| `/api/logo` | `logo/route.ts` | POST | Replaces the site logo (writes via `src/lib/logo.ts`). |
| `/api/upload/image` | `upload/image/route.ts` | POST | Header/hero image → `UPLOAD_DIR/images/`. |
| `/api/upload/pdf` | `upload/pdf/route.ts` | POST / **DELETE** | POST: report document → `UPLOAD_DIR/reports/<locale>/`. DELETE `?path=/uploads/reports/<locale>/<file>`: removes the PDF (used when a report row is deleted) — path-traversal safe via `resolveUploadPath`, idempotent on missing file. |
| `/api/contact/send` | `contact/send/route.ts` | POST | **Public** (no session): validates Name/Subject/Email/Message, checks the honeypot (`company_website`), sends via `src/lib/email.ts`. 200 `{ok:true}` / 400 invalid / 502 SMTP failure (generic message). |
| `/uploads/[...path]` | `uploads/[...path]/route.ts` | GET | Serves uploaded files (MIME map incl. `application/pdf`; path-traversal guarded). |

> **Next.js route-module rule:** a `route.ts` may only export HTTP handler functions
> (`GET/POST/PUT/…`). Any helper must live in `src/lib` (e.g. `logo.ts`, `page-content-validation.ts`,
> `uploads.ts`). The build type-checks this and fails otherwise.

### 4.6 SEO routes & metadata (Phase 4)

| Route / feature | File | Purpose |
|-----------------|------|---------|
| 301 redirects (old `/eng`·`/chi` ASP/PHP URLs → clean URLs) | `next.config.mjs` `redirects()` | PRD §11 mapping with `statusCode: 301` (Next's `permanent: true` maps to 308); catch-alls `/eng/:path*`→`/en/`, `/chi/:path*`→`/zh/`. Table asserted by `src/lib/redirects.test.ts`. Root `/`→`/en/` is done by the next-intl middleware (verify, don't duplicate). |
| `/sitemap.xml` | `sitemap.xml/route.ts` + `src/lib/sitemap.ts` | Dynamic sitemap of **published** `page_contents` rows × locales plus the static `announcements` page; `dynamic = "force-dynamic"` (never statically optimized); absolute URLs from `NEXT_PUBLIC_SITE_URL`; `home` maps to `/en/`,`/zh/`. |
| `/robots.txt` | `robots.txt/route.ts` + `src/lib/robots.ts` | `User-agent: *` / `Allow: /` + absolute `Sitemap:` URL. |
| Open Graph tags | `src/lib/metadata.ts` → `buildPageMetadata(data, locale)` | `og:title/description/image` on every public page via `generateMetadata`; image = hero (`getUploadUrl`) else `/logo.svg` (TD-29); locale `en_HK`/`zh_HK`. |
| GA4 analytics | `src/components/layout/GAScript.tsx` (rendered from `[locale]/layout.tsx`) | Loads `gtag` only when `site_settings.ga4_tracking_id` is set (D13); `strategy="afterInteractive"`. |
| 404 pages | `[locale]/not-found.tsx` (localized) + `not-found.tsx` (English fallback) | Locale-aware Back-to-Home; App Router responds with HTTP 404. Copy lives in `messages/*.json` → `notFound.*`. |

### 4.7 Admin routes (`src/app/[locale]/admin/`)

| Route | File | Purpose |
|-------|------|---------|
| `/admin/layout.tsx` | `layout.tsx` | Auth shell: reads session, redirects to login when absent, renders `AdminNav`. Login/setup render standalone. |
| `/admin` (dashboard) | `page.tsx` | Overview counts + recent activity (`listPagesWithContent`, `getRecentPageActivity`). |
| `/admin/pages` | `pages/page.tsx` | Table of all pages with per-locale published status + Edit links. |
| `/admin/pages/[slug]` | `pages/[slug]/page.tsx` | Loads EN+ZH rows → `<PageEditor/>`. Unknown slug → `notFound()`. |
| `/admin/settings` | `settings/page.tsx` | Loads site settings → `<SettingsForm/>`. |
| `/admin/change-password` | `change-password/page.tsx` | In-app password change form. |
| `/admin/login` | `login/page.tsx` | Login form (public). |
| `/admin/setup` | `setup/page.tsx` | First-run account creation (public). |
---

## 5. Database (Prisma + SQLite)

### 5.1 Schema (`prisma/schema.prisma`)

Prisma 7 uses the `prisma-client` generator with output under `src/generated/prisma`.
The datasource URL and seed command live in the root `prisma.config.ts`; the shared
SQLite URL resolver keeps the CLI and driver adapter pointed at `prisma/data/vvh.db`.

| Model | Purpose | Notes |
|-------|---------|-------|
| `AdminUser` | Admin accounts. | Password = bcrypt hash (12 rounds). |
| `Page` | One row per public page slug. | `slug` unique; `menuOrder` controls admin-listing order; `isVisible`. |
| `PageContent` | Per-page × per-locale content. | **One row per `(pageId, locale)`** (`@@unique([pageId, locale])`). Fields: `title`, `metaTitle`, `metaDescription`, `heroImage`, `contentHtml`, `breadcrumbLabel`, `isPublished`. `metaTitle`/`metaDescription` feed SEO title/description **and the OG tags** (Phase 4); `heroImage` → `og:image`; `isPublished` drives the sitemap. |
| `Report` | Financial/ESG report metadata. | **NOT USED (TD-30 Option A)** — reports live in `contentHtml` JSON envelope (`report-rows.ts`). Reserved; candidate for removal. |
| `Announcement` | Announcement metadata. | **NOT USED (TD-30 Option A)** — announcements use the Datalink iframe. Reserved; candidate for removal. |
| `SiteSetting` | Global key/value settings. | `key` unique; `locale` nullable — global settings have `locale = NULL`. Keys: `site_name`, `ga4_tracking_id` (GA4 measurement ID, D13 — consumed by `GAScript`). |

### 5.2 Seed (`prisma/seed.ts`) + `src/lib` helpers

- `prisma/seed.ts` upserts:
  - the **9 CMS `Page` rows** (from its own `PAGES` array — `announcements` is excluded: Datalink iframe, no editor), and
  - **18 `PageContent` rows** (9 pages × `en`/`zh`) using the placeholder content, custom builders for:
    - `board-of-directors` → director-card HTML (`directorCardsHtml`),
    - `corporate-governance` → governance PDF-link HTML (`governanceHtml`),
    - `financial-reports` / `esg-reports` / `corporate-communications` → report JSON envelope
      (`buildReportContent`).
- Re-running the seed is **idempotent** (`upsert`) and **prunes** `Page` rows that are no longer
  CMS-managed (their `PageContent` rows cascade-delete) — keeping the admin pages listing free of
  pages like `announcements`.

### 5.3 Data files

- SQLite file: `prisma/data/vvh.db` (`DATABASE_URL="file:./data/vvh.db"`).
- Migrations live in `prisma/migrations/`.

---

## 6. Commands (`package.json`)

### Prerequisites and first-time setup

- Node.js 24 (the repository pins this in `.nvmrc` and `.node-version`); CI and
  the Docker builder use npm 11.
- SQLite is bundled through Prisma's `better-sqlite3` adapter; no separate DB
  server is needed.

From the repository root, in PowerShell:

```powershell
Copy-Item .env.example .env
# Set a unique JWT_SECRET in .env before running the app.
New-Item -ItemType Directory -Force .\prisma\data
npm install --global npm@11
npm ci
npm run db:push
npm run seed
npm run dev
```

The development server listens on port **3000**; open `http://localhost:3000/en/`.
`npm ci` runs `postinstall` and generates the Prisma client. `DATABASE_URL` in
`.env` points to `prisma/data/vvh.db`; `db:push` creates/updates its schema and
`seed` installs the baseline CMS content.

### Build and run

```powershell
npm run build
```

The project sets `output: "standalone"`. Next.js does not support `next start`
for standalone output; use the Docker workflow in [docker-command.md](../docker-command.md)
for a production-like run. The Dockerfile copies the standalone server and its
static assets into the runtime image.

### Available npm scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `next dev` | Local dev server. |
| `build` | `next build` | Production build. |
| `start` | `next start` | Present in `package.json`, but incompatible with this project's `output: "standalone"` setting; use the Docker runtime for production-like runs. |
| `lint` | `eslint .` | ESLint. Next.js 16 removed `next lint`; config is the flat `eslint.config.mjs` (spreads `eslint-config-next/core-web-vitals`). |
| `typecheck` | `tsc --noEmit` | TypeScript check without emitting files. |
| `test` | `vitest run` | Run all tests. |
| `test:watch` | `vitest` | Watch mode. |
| `db:migrate` | `prisma migrate dev` | Create/apply migrations using `prisma.config.ts`. |
| `db:push` | `prisma db push` | Push schema without migration file (dev). |
| `db:studio` | `prisma studio` | Browser DB viewer. |
| `seed` / `content:migrate` | `prisma db seed` | Runs `prisma/seed.ts` from the Prisma config (idempotent). |
| `postinstall` | `prisma generate` | Auto-generates the Prisma 7 client into `src/generated/prisma` on install. |
| `backup` | `tsx scripts/backup.ts` | Archives SQLite + uploads. |
| `reset-password` | `tsx scripts/reset-password.ts` | CLI admin password reset (bcrypt 12 rounds — compat with in-app change). |
| `import:content` | `tsx scripts/import-report-rows.ts` | Imports downloaded Financial/ESG report PDFs into DB report rows (idempotent; tolerant filename matching — see §3.8). |
---

## 7. Environment Variables

| Var | Used by | Purpose |
|-----|---------|---------|
| `DATABASE_URL` | Prisma CLI + `src/lib/prisma.ts` | SQLite file path (`file:./data/vvh.db`). A shared resolver maps it to the existing `prisma/data/vvh.db` location for both the Prisma CLI and app adapter. Required for Prisma CLI commands and client initialization. |
| `JWT_SECRET` | `src/lib/auth.ts` | Signs/verifies admin session tokens. Set a unique secret; do not rely on the source's development fallback. |
| `NEXT_PUBLIC_SITE_URL` | `src/lib/uploads.ts` (`getUploadUrl`), `src/lib/metadata.ts`, sitemap/robots routes | Absolute URLs for uploads, OG images, sitemap and robots.txt. Next.js inlines this value at build time; pass it as a Docker build argument when building an image for a different site URL. |
| `UPLOAD_DIR` | upload helpers/routes | Uploads root (default `./uploads`). |
| `MAX_FILE_SIZE` | upload helpers | Image upload limit (default 5 MB). |
| `MAX_DOC_SIZE` | upload helpers | Report/document upload limit (default 50 MB). |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_RECIPIENT` | `src/lib/email.ts` | Contact-form email; host and recipient are needed to send. Port defaults to 25. |
| `SMTP_USER` / `SMTP_PASS` | `src/lib/email.ts` | Optional SMTP credential fallback; both must be set to enable authentication. |
| `PORT` / `HOSTNAME` | Dockerfile / production Compose | Runtime listen settings; the image defaults to port `3000` and host `0.0.0.0`. |
| `NODE_ENV` | Next.js / production Compose | Production Compose sets `production`; Next.js manages the local development mode. |
| `LOGO_FILE_PATH` | `src/lib/logo.ts` | Test-only override for logo writes. |
| `MIGRATE_ON_DEPLOY` | `deploy.sh` | Production-server-only migration switch; defaults to `false`. |

`.env.example` documents the variables intended for local setup and production
deployment. The default `docker-compose.yml` forwards the variables listed in
that Compose file; it does not forward every optional application variable
(including `MAX_DOC_SIZE`, `SMTP_USER`, or `SMTP_PASS`).

---

## 8. Testing Conventions

- Framework: **Vitest** + Testing Library (`jest-dom`). Config in `vitest.config.mts` (jsdom, `@` → `src`).
- Test files live **next to the code** (`*.test.ts` / `*.test.tsx`) — this is a deliberate pattern.
- **Use `renderWithLocale(ui, "en"|"zh")`** (from `src/test/utils.tsx`) for any component that calls
  `useTranslations`; it wraps in `NextIntlClientProvider` with the real `messages/*.json`.
- **Server-component tests:** `await Component({ params: ... })` to resolve the JSX, then render it.
  In this Next.js app, `params` is a **Promise**, so pass `Promise.resolve(...)`, e.g.
  `renderWithLocale(await BoardOfDirectorsPage({ params: Promise.resolve({ locale: "en" }) }))`.
  Mock `getPageData` (`@/lib/pages`) via `vi.mock` + `vi.hoisted`.
- **Route tests** use `next/server` `NextRequest`; the second handler argument is
  `{ params }: { params: Promise<{ … }> }` (also awaited inside the handler), e.g.
  `await GET(request, { params: Promise.resolve({ slug: "home" }) })`.
- **Environment:** `vitest.config.mts` defaults to `jsdom`. Add a `// @vitest-environment node`
  docblock to any suite that imports `next.config.mjs` (e.g. `src/lib/redirects.test.ts`) — the
  next-intl plugin resolves its own filename from the document base URL and breaks under jsdom.
- **Database boundary:** mock `@/lib/page-content` / `@/lib/auth` / Prisma at the module seam —
  never hit a real SQLite DB in unit tests (`src/lib/pages.test.ts`, `page-content.test.ts`, etc. are
  examples).
- **Run:** `npm test` (full), or `npx vitest run <path>` for a subset. CI also runs
  `npm run lint`, `npm run build`, and `npm run typecheck`.
---

## 9. Conventions, Rules & Gotchas (read before touching code)

1. **Server vs Client components.** Public pages and data access stay server-side. Only add
   `"use client"` where interactivity is genuinely needed (editor forms, tabs, expand/collapse,
   table sorting, upload pickers). Server-only libs (`auth`, `page-content`, `site-settings`,
   `pages`) must never be imported into client components — call `/api` instead.

2. **Route modules export only HTTP handlers.** A `route.ts` that exports a helper function breaks
   `next build` (Next type-checks all exports). Put helpers in `src/lib` (see `logo.ts`,
   `page-content-validation.ts`, `uploads.ts`).

3. **Locale routing.** Everything user-facing is under `[locale]` (`/en/...`, `/zh/...`). `api` and
   `uploads` are not locale-prefixed. `generateMetadata` must be async because it awaits `getPageData`.

4. **`useTranslations` timing.** Server components can call `useTranslations` only while rendering
   inside the provider. That's why report pages split into an async data wrapper + a sync `*View`
   component (see §4.2 note). Message keys must exist in **both** `messages/en.json` and
   `messages/zh.json`, or `t()` returns the key name literally.

5. **i18n namespace collisions.** Namespaces inside `admin` must not overlap with nav-label strings.
   (The `admin.settings` label was once clobbered by the settings-form key — fixed by renaming the
   form namespace to `admin.settingsForm`.) Keep one namespace per top-level purpose.

6. **`getPageData` resolution** (`src/lib/pages.ts`): published DB row → DB content
   (`isDbContent: true`); missing row **or unpublished** → placeholder (`isDbContent: false`). There is
   **no 404 for unpublished locales** — the seeded placeholder is shown instead. (This intentionally
   overrides the earlier D8 404 behavior.)

7. **Content format by page type.** The CMS editor is chosen by `PAGE_EDITOR_TYPES` in `PageEditor.tsx`:
   - default → **WYSIWYG** (`TipTapEditor`) — paragraphs/headings/bold/italic/links; tables are NOT supported.
   - `corporate-details` → **key/value** (`KeyValueEditor`) — stores `<table>` HTML (`key-value.ts`).
   - `financial-reports`/`esg-reports`/`corporate-communications` → **reports** (`ReportsEditor`) —
     stores a JSON envelope (`report-rows.ts`) consumed by `ReportsTable` on the public page.
   When adding a new structured page, register its slug here and add a matching public render path.
8. **Uploads must stay relative.** Store `/uploads/...` paths in the DB; construct absolute URLs at
   render time (`getUploadUrl`). `uploads/` are served by the `/uploads` route handler (not `public/`),
   so runtime uploads survive `output: "standalone"` and the Docker mount.

9. **Logo contract.** `Logo.tsx` loads `/logo.svg`. In dev, `/api/logo` overwrites `public/logo.svg`;
   in a standalone prod build it writes to `UPLOAD_DIR/logo.svg` (served at `/uploads/logo.svg`) —
   which `Logo.tsx` does **not** currently load. A production follow-up is documented in the
   phase-2b checklist if logo replacement is needed in prod.

10. **Admin security.** Middleware only checks cookie presence for `/admin/*` and skips `/api`
    entirely — every API route calls `getSession()` and returns 401 when absent. Keep this pattern
    for new endpoints.

11. **PDFs / reports.** Public reports come from `page_contents.contentHtml` — a JSON report
    envelope read by `getReportRows()` (`src/lib/report-rows.ts`). The default rows live in
    `placeholders.ts` (the single static-content source) as an envelope too. The `Report`/`Announcement`
    tables are **NOT USED** (TD-30 Option A): announcements render the Datalink iframe; reports stay in
    the envelope. Within the CMS: D11 — policy PDFs are pasted as WYSIWYG links; D6 — files live
    under `uploads/reports/<locale>/`.

12. **Slug sync.** When adding a page, keep slugs in sync across `navigation.ts` (nav source of truth — includes `announcements`, which is **public-only**), `placeholders.ts` (fallback content — **exclude** `announcements`), and `prisma/seed.ts` (CMS pages — **exclude** `announcements`).

13. **Checks to keep green.** Run the same checks as CI: `npm run lint`, `npm test`,
    `npm run build`, and `npm run typecheck`. Do not rely on a fixed test-count or
    lint-warning baseline; these change as the codebase evolves.

14. **Documentation.** Update the relevant setup, deployment, or feature documentation when
    behavior changes. Completed phase task lists are historical records; do not append unrelated
    work to them.

15. **Async request APIs.** In the current Next.js version, `params`, `searchParams`, `cookies()` and
    `headers()` are all **async** now — always `await` them:
    - Page / layout / route props: declare `params: Promise<{ locale: string }>`, then
      `const { locale } = await params;` before using it.
    - `const cookieStore = await cookies();` and `const headersList = await headers();`
      (`src/lib/auth.ts`, `ContentWithSidebar.tsx`).
    - `TemplateShell` is deliberately **synchronous** — resolve `x-pathname` in the async page and pass it
      down as the `pathname` prop (React only supports async components on the server).
    - Tests call async server components as functions, so pass `params: Promise.resolve({ … })`.
    See `DEPLOYMENT.md` §2.3 for the migration notes.

16. **Next.js 16 specifics.**
    - **Turbopack is the default builder** for `next dev` *and* `next build` (opt out with `next build --webpack`).
    - **`middleware.ts` → `proxy.ts`** — the file exports `proxy()`; `config.matcher` is unchanged.
    - **`next lint` is gone** — `npm run lint` is `eslint .` with the flat `eslint.config.mjs`. Add new rule
      overrides there, not to an `.eslintrc.json` (deleted).
    - **Do not add** `next.config.ts`, experimental flags, `serverExternalPackages` or Cache Components opt-ins
      without a plan: `next.config.mjs` keeps the stable config, and the next-intl plugin self-detects Next ≥ 16.
    - Any `path` call Turbopack cannot statically scope **must** be annotated `/*turbopackIgnore: true*/`, otherwise
      the whole project is traced into `.next/standalone` and shipped inside the Docker image.
    - Full rationale and the verification log: `DEPLOYMENT.md` §2.4.

---

## 10. Contribution Workflow

1. Create a focused topic branch from `main`.
2. Make the change and update directly related documentation and tests.
3. Before opening a pull request, run `npm run lint`, `npm test`, `npm run build`,
   and `npm run typecheck` from the repository root.
4. Open a pull request targeting `main` and review the CI and Security workflow
   results. Both workflows are configured for pull requests to `main`.

---

*End of VVH Developer Guide. See the phase docs for project history and the rationale behind
the current architecture.*