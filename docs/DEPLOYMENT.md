# Deployment (Hostinger, static)

Target: `https://loco.consult-matt.com`. It's a subdomain of `consult-matt.com` (account `u655117770`), created 2026-12-18 via the Hostinger API.
Document root: `/home/u655117770/domains/consult-matt.com/public_html/loco`. The main site's root is never touched.

## Build

```
npm ci
npm run typecheck && npm run lint && npm test && npm run build
```

`dist/` holds `index.html`, `assets/`, `sw.js`, `manifest.webmanifest`, icons and `.htaccess`. Upload the **contents** of `dist/`, not the folder itself.

## Option A: Claude deploys (Hostinger connector)

This needs a cloud environment that allows `srv1537-files.hstgr.io` and `loco.consult-matt.com`. That's the personal "Loco-Game" environment, selected in Project settings.
1. `cd dist && zip -r ../loco-dist.zip . && cd ..` (the zip must contain `.htaccess`).
2. `hosting_files_start-upload` with domain `loco.consult-matt.com`, path `domains/consult-matt.com/public_html/loco/loco-dist.zip`, and size = `wc -c`. Run the returned command with `FILE=loco-dist.zip`.
3. `hosting_websites_deploy-static-site-archive` with domain `loco.consult-matt.com` and archive_path `loco-dist.zip`. Poll `hosting_jobs_status` until it succeeds.
4. Verify: load `https://loco.consult-matt.com` in headless Chromium, check there are no console errors, the service worker registers, and `/some/deep/link` falls back to the app.

## Option B: manual (hPanel)

hPanel → Websites → consult-matt.com → File Manager → `public_html/loco` → upload the contents of `dist/` (enable "show hidden files" so `.htaccess` goes too).

## Notes

- `.htaccess` forces HTTPS, falls back to `index.html` for client routes, serves `index.html`/`sw.js`/manifest with no-cache and hashed assets with a one-year immutable cache, and sets nosniff/referrer/permissions headers.
- SSL: Hostinger issues Let's Encrypt for subdomains automatically. If HTTPS fails right after creation, wait about 15 min or reinstall SSL in hPanel.
- No secrets, env files or server code exist. Never store Hostinger passwords in the repo.
