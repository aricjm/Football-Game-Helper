# Gridiron Index

A responsive, dark-mode player roster. The app automatically loads the shared roster from the public JSONBin and saves additions, removals, and imported rosters back to it. Changes are also saved locally in the browser as a fallback.

## Deploy on GitHub Pages

1. Push this repository to GitHub.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/(root)`, then save.
4. Open the published Pages URL. The app fetches the latest roster from JSONBin on startup and saves roster changes there automatically.

No Netlify function, server, master key, or passcode is needed. The public bin ID is in `app.js`; it is not a secret.

Position, era, and NFL-logo team filters are multi-select toggles; use the Team **All / None** controls for quick selection, or **Clear filters** to reset every filter. Team filters use NFL franchise logos from ESPN's public image CDN. If a logo cannot load, the button displays a short team abbreviation instead.

## Local use

Serve this folder with any static HTTP server and open its local URL. The app fetches `data.json`, so opening `index.html` directly as a `file://` URL is not supported. On a local static server it can still load and sync with the same JSONBin.

## Important: public read and write access

The app connects directly to the public bin using unauthenticated browser requests. The read and write flow was tested successfully. Anyone who discovers the bin ID can read, replace, or erase its roster. Do not store private data there. Use **Export JSON** regularly to keep a backup. If the bin owner later changes its public permissions or JSONBin stops allowing browser updates, cloud sync will fail; the app will show an offline status and keep edits in that browser's local storage.
