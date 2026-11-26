# pnl (teshrij.xyz/pnl) — how it is published (since 2026-11-27)

The public site holds only a blank shell: `index.html` (sign-in), `panel.html` + `js/shell.js`, `js/config.js`,
`css/`, `img/`. The real panel lives in `app/` (`app/panel.html` + `app/js/*.js`) and is NOT published
(`_config.yml` excludes it; this file too).

After signing in, `js/shell.js` fetches the panel body and scripts from the edge function **app_view** with the
session token (admin login only, `requireAdmin`), puts the body in the page, runs the scripts in order as blob:
URLs (the CSP allows `blob:`), then fires DOMContentLoaded again.

**Changing the panel = edit `app/`, push as usual, AND run `~/Projects/ui_gate/deploy.sh pnl`.** Pushing alone
does not change what staff see. New script? Add it to `app/panel.html`; build.py picks up every
`<script src>` in it (except `js/config.js`, which the shell loads).
