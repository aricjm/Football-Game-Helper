# Gridiron Index

A responsive, dark-mode player roster for GitHub Pages. The 502 starter players load from `data.json`; changes are saved in the current browser. Use **Export JSON** and **Import JSON** for a portable backup, or connect the optional Worker to sync a shared roster through JSONBin.

## Run locally

Serve this folder with any static HTTP server and open its local URL. The app fetches `data.json`, so opening `index.html` directly as a `file://` URL is not supported.

## Publish on GitHub Pages

1. Push the project files to a GitHub repository.
2. In **Settings → Pages**, choose the branch and `/ (root)` folder, then save.
3. Open the published site. It works without cloud setup; each browser keeps its own copy.

## Secure JSONBin sync

GitHub Pages is static, so a JSONBin master key must not be added to `app.js`, HTML, or any other published file. Use the included `worker.js` as a Cloudflare Worker proxy instead:

1. Create a Worker in the Cloudflare dashboard and deploy the contents of `worker.js`.
2. Add these Worker variables under **Settings → Variables and Secrets**:
   - `JSONBIN_MASTER_KEY` — add as a **secret**, not a plain-text variable.
   - `JSONBIN_BIN_ID` — `6b10725375de94618d3e69a3`, the public bin containing the roster.
   - `SYNC_TOKEN` — create a separate, strong passcode for this app and add it as a **secret**.
   - `ALLOWED_ORIGIN` — the exact site origin, such as `https://your-name.github.io` (no path or trailing slash). For local testing, use the local server origin instead.
3. Deploy the Worker again after setting the variables.
4. In Gridiron Index, open **Cloud sync**, enter the Worker URL and `SYNC_TOKEN`, then select **Download cloud data** to load the existing bin on this device. Choose **Upload this device** only when you intend to replace the bin with this device's local roster.
5. On another device, open the same site, enter the same Worker URL and passcode, and choose **Download cloud data**.

The app never stores the JSONBin key or sync passcode in its source. The Worker restricts requests to the configured site origin and requires the separate sync passcode. Upload replaces the cloud roster; download replaces the local roster after confirmation. Keep JSON backups before replacing data.

**Credential hygiene:** a master key pasted into chat or any other shared location should be rotated in JSONBin before configuring the Worker. Never reuse that master key as the app's `SYNC_TOKEN`.
