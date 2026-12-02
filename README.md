# Gridiron Index

A responsive, dark-mode player roster. The 502 starter players load from `data.json`; changes are saved in the current browser. Use **Export JSON** and **Import JSON** for a portable backup, or deploy the included Netlify Function to sync a shared roster through JSONBin.

## Run locally

Serve this folder with any static HTTP server and open its local URL. The app fetches `data.json`, so opening `index.html` directly as a `file://` URL is not supported.

## Deploy to Netlify and connect JSONBin

1. Push this repository to GitHub.
2. In Netlify, choose **Add new site → Import an existing project**, connect GitHub, and select this repository. Leave the build command empty; the included `netlify.toml` sets the publish directory and functions folder.
3. In the Netlify site’s **Environment variables** settings, add:
   - `JSONBIN_MASTER_KEY` — your JSONBin master key; mark it as a secret/sensitive value.
   - `JSONBIN_BIN_ID` — `6b10725375de94618d3e69a3`, the bin containing the roster.
   - `SYNC_TOKEN` — a separate, strong passcode for app sync. Do not reuse your JSONBin master key.
   - `ALLOWED_ORIGIN` — the exact origin serving the app, e.g. `https://your-site.netlify.app` (no trailing slash or path). If the app will instead be opened from GitHub Pages, use that exact Pages origin.
4. Deploy again after adding or changing environment variables.
5. In Gridiron Index, open **Cloud sync**. Enter the Netlify site URL and `SYNC_TOKEN`, then select **Download cloud data** to load your existing bin. On another device, enter the same URL and passcode and download again.

The Netlify Function in `netlify/functions/players.mjs` keeps the JSONBin key server-side, checks the app origin and passcode, and validates roster data. The site can be opened from Netlify (recommended) or hosted separately on GitHub Pages; for a separate frontend, allow its exact origin in `ALLOWED_ORIGIN`. Upload replaces the cloud roster; download replaces the local roster after confirmation. Keep JSON backups before replacing data.

### Local Netlify testing

Install the Netlify CLI, then run `netlify dev` in this folder. Configure the same environment variables for the local site, with `ALLOWED_ORIGIN` set to the local URL printed by the CLI. Enter that local URL in **Cloud sync**.

**Credential hygiene:** a master key pasted into chat or any other shared location should be rotated in JSONBin before configuring Netlify. Never add it to the frontend source or commit it to Git.
