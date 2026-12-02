const POSITIONS = ["QB", "RB", "WR", "TE", "DEF"];
const ERAS = ["60s", "70s", "80s", "90s", "00s", "10s", "20s"];
const STORAGE_KEY = "gridiron-index.players.v1";
const DATA_FILE = "./data.json";
const JSONBIN_API = "https://api.jsonbin.io/v3";
const JSONBIN_BIN_ID = "6b10725375de94618d3e69a3";

const state = {
  players: [],
  positions: new Set(POSITIONS),
  eras: new Set(ERAS),
  sortBy: "RT",
  sortDirection: -1,
  syncReady: false,
  syncVersion: 0,
};

const elements = {
  table: document.querySelector("#players-table"),
  positions: document.querySelector("#position-filters"),
  eras: document.querySelector("#era-filters"),
  teamFilter: document.querySelector("#team-filter"),
  teamOptions: document.querySelector("#team-options"),
  search: document.querySelector("#player-search"),
  visibleCount: document.querySelector("#visible-count"),
  totalCount: document.querySelector("#total-count"),
  topRating: document.querySelector("#top-rating"),
  topPlayer: document.querySelector("#top-player"),
  teamCount: document.querySelector("#team-count"),
  rosterCount: document.querySelector("#roster-count"),
  saveStatus: document.querySelector("#save-status"),
  toast: document.querySelector("#toast"),
  playerDialog: document.querySelector("#player-dialog"),
  playerForm: document.querySelector("#player-form"),
};

let toastTimer;
let syncTimer;
let syncInFlight = false;
let syncDirty = false;
let syncRetryDelay = 5000;

function isPlayerList(value) {
  return Array.isArray(value) && value.every((player) =>
    player &&
    POSITIONS.concat(["WF", "RS"]).includes(player.POS) &&
    Number.isInteger(Number(player.YEAR)) &&
    typeof player.PLAYER === "string" &&
    Number.isFinite(Number(player.RT)) &&
    typeof player.TEAM === "string" &&
    ERAS.includes(player.ERA)
  );
}

function cleanPlayers(players) {
  return players.map(({ POS, YEAR, PLAYER, RT, TEAM, ERA }) => ({
    POS,
    YEAR: Number(YEAR),
    PLAYER: PLAYER.trim(),
    RT: Number(RT),
    TEAM: TEAM.trim(),
    ERA,
  }));
}

function savePlayers({ sync = true } = {}) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.players));
  if (!sync) return;
  state.syncVersion += 1;
  scheduleCloudSave();
}

function setSyncStatus(message, isError = false) {
  elements.saveStatus.textContent = message;
  elements.saveStatus.title = isError ? "Changes are saved on this device, but cloud sync failed." : message;
  elements.saveStatus.closest(".local-status").classList.toggle("sync-error", isError);
  elements.saveStatus.closest(".local-status").classList.toggle("syncing", !isError && message !== "Synced");
}

function scheduleCloudSave() {
  if (!state.syncReady) return;
  syncDirty = true;
  setSyncStatus("Saving…");
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncPlayersToCloud, 500);
}

function notify(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 2600);
}

function addChoice(container, value, selectedSet, onChange, label = value) {
  const choice = document.createElement("label");
  choice.className = "choice";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = value;
  input.checked = selectedSet.has(value);
  input.addEventListener("change", () => {
    if (input.checked) selectedSet.add(value);
    else selectedSet.delete(value);
    onChange();
  });
  const text = document.createElement("span");
  text.textContent = label;
  choice.append(input, text);
  container.append(choice);
}

function renderFilters() {
  elements.positions.replaceChildren();
  elements.eras.replaceChildren();
  const otherPositions = [...new Set(state.players.map((player) => player.POS))]
    .filter((position) => !POSITIONS.includes(position))
    .sort();
  [...POSITIONS, ...otherPositions].forEach((position) => {
    if (!state.positions.has(position) && state.positions.size === 0) return;
    addChoice(elements.positions, position, state.positions, render, position);
  });
  ERAS.forEach((era) => addChoice(elements.eras, era, state.eras, render));
  const teams = [...new Set(state.players.map((player) => player.TEAM))].sort((a, b) => a.localeCompare(b));
  elements.teamOptions.replaceChildren();
  teams.forEach((team) => {
    const option = document.createElement("option");
    option.value = team;
    elements.teamOptions.append(option);
  });
}

function currentPlayers() {
  const search = elements.search.value.trim().toLocaleLowerCase();
  const team = elements.teamFilter.value.trim().toLocaleLowerCase();
  return state.players
    .map((player, index) => ({ player, index }))
    .filter(({ player }) =>
      state.positions.has(player.POS) &&
      state.eras.has(player.ERA) &&
      (!team || player.TEAM.toLocaleLowerCase().includes(team)) &&
      (!search || Object.values(player).some((value) => String(value).toLocaleLowerCase().includes(search)))
    )
    .sort((a, b) => {
      const left = a.player[state.sortBy];
      const right = b.player[state.sortBy];
      const result = typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: "base" });
      return result * state.sortDirection || a.index - b.index;
    });
}

function setCell(row, value, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = String(value);
  row.append(cell);
  return cell;
}

function renderTable(players) {
  elements.table.replaceChildren();
  if (!players.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.className = "empty-row";
    cell.textContent = "No players match these filters. Try adjusting your search.";
    row.append(cell);
    elements.table.append(row);
    return;
  }

  players.forEach(({ player, index }) => {
    const row = document.createElement("tr");
    const pos = setCell(row, player.POS);
    pos.replaceChildren();
    const posBadge = document.createElement("span");
    posBadge.className = "position-badge";
    posBadge.textContent = player.POS;
    pos.append(posBadge);
    setCell(row, player.YEAR);
    setCell(row, player.PLAYER, "player-name");
    const rating = setCell(row, player.RT, "rating");
    rating.textContent = String(player.RT);
    setCell(row, player.TEAM);
    const era = setCell(row, player.ERA);
    era.replaceChildren();
    const eraBadge = document.createElement("span");
    eraBadge.className = "era-badge";
    eraBadge.textContent = player.ERA;
    era.append(eraBadge);
    const actions = document.createElement("td");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-button";
    remove.textContent = "Remove";
    remove.disabled = !state.syncReady;
    remove.setAttribute("aria-label", `Remove ${player.PLAYER}`);
    remove.addEventListener("click", () => {
      state.players.splice(index, 1);
      savePlayers();
      renderFilters();
      render();
      notify(`${player.PLAYER} removed`);
    });
    actions.append(remove);
    row.append(actions);
    elements.table.append(row);
  });
}

function renderStats(visiblePlayers) {
  elements.visibleCount.textContent = visiblePlayers.length.toLocaleString();
  elements.totalCount.textContent = `of ${state.players.length.toLocaleString()} total players`;
  const top = [...state.players].sort((a, b) => b.RT - a.RT)[0];
  elements.topRating.textContent = top ? String(top.RT) : "—";
  elements.topPlayer.textContent = top ? `${top.PLAYER} · ${top.TEAM}` : "No players yet";
  elements.teamCount.textContent = new Set(state.players.map((player) => player.TEAM)).size.toLocaleString();
  elements.rosterCount.textContent = `${visiblePlayers.length.toLocaleString()} RECORD${visiblePlayers.length === 1 ? "" : "S"}`;
  document.querySelectorAll("th.sortable").forEach((heading) => {
    const mark = heading.querySelector(".sort-mark");
    mark.textContent = heading.dataset.sort === state.sortBy ? (state.sortDirection === 1 ? "↑" : "↓") : "";
    heading.setAttribute("aria-sort", heading.dataset.sort === state.sortBy
      ? (state.sortDirection === 1 ? "ascending" : "descending")
      : "none");
  });
  document.querySelector("#clear-team").hidden = !elements.teamFilter.value;
}

function render() {
  const visiblePlayers = currentPlayers();
  renderTable(visiblePlayers);
  renderStats(visiblePlayers);
  document.querySelector("#add-player").disabled = !state.syncReady;
  document.querySelector("#import-data").disabled = !state.syncReady;
}

function resetFilters() {
  state.positions = new Set([...POSITIONS, ...state.players.map((player) => player.POS)]);
  state.eras = new Set(ERAS);
  elements.teamFilter.value = "";
  elements.search.value = "";
  renderFilters();
  render();
}

function setFormOptions() {
  const positionSelect = elements.playerForm.elements.POS;
  const positions = [...new Set([...POSITIONS, ...state.players.map((player) => player.POS)])];
  positionSelect.replaceChildren(...positions.map((position) => new Option(position, position)));
  const eraSelect = elements.playerForm.elements.ERA;
  eraSelect.replaceChildren(...ERAS.map((era) => new Option(era, era)));
}

function eraForYear(year) {
  return `${String(Math.floor(year / 10) * 10).slice(-2)}s`;
}

function exportPlayers() {
  const data = new Blob([`${JSON.stringify(state.players, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = "gridiron-players.json";
  link.click();
  URL.revokeObjectURL(url);
  notify("JSON backup downloaded");
}

function validateImportedPlayers(value) {
  if (!Array.isArray(value) || !value.every((player) =>
    player &&
    typeof player.POS === "string" &&
    Number.isInteger(Number(player.YEAR)) &&
    Number(player.YEAR) >= 1900 && Number(player.YEAR) <= 2099 &&
    typeof player.PLAYER === "string" && player.PLAYER.trim() &&
    Number.isFinite(Number(player.RT)) && Number(player.RT) >= 0 && Number(player.RT) <= 100 &&
    typeof player.TEAM === "string" && player.TEAM.trim() &&
    ERAS.includes(player.ERA)
  )) {
    throw new Error("The file must contain a JSON array of players with POS, YEAR, PLAYER, RT, TEAM, and ERA fields.");
  }
  return cleanPlayers(value);
}

async function loadPlayers() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!isPlayerList(parsed)) throw new Error("Saved player data is invalid. Import a valid JSON backup to continue.");
    state.players = cleanPlayers(parsed);
  } else {
    const response = await fetch(DATA_FILE);
    if (!response.ok) throw new Error(`Could not load ${DATA_FILE} (${response.status}).`);
    const parsed = await response.json();
    if (!isPlayerList(parsed)) throw new Error("The starter data file contains invalid player records.");
    state.players = cleanPlayers(parsed);
    savePlayers({ sync: false });
  }
  state.positions = new Set([...POSITIONS, ...state.players.map((player) => player.POS)]);
  renderFilters();
  setFormOptions();
  render();
  setSyncStatus("Connecting…");
  try {
    const players = await fetchCloudPlayers();
    state.players = players;
    state.positions = new Set([...POSITIONS, ...state.players.map((player) => player.POS)]);
    savePlayers({ sync: false });
    state.syncReady = true;
    renderFilters();
    setFormOptions();
    render();
    setSyncStatus("Synced");
  } catch (error) {
    state.syncReady = true;
    render();
    setSyncStatus("Offline · saved here", true);
    console.error("Could not load shared roster:", error);
  }
}

async function fetchCloudPlayers() {
  const response = await fetch(`${JSONBIN_API}/b/${JSONBIN_BIN_ID}/latest?meta=false`, { cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Cloud sync failed (${response.status}).`);
  return validateImportedPlayers(result);
}

async function refreshCloudPlayers() {
  if (!state.syncReady || syncInFlight) return;
  if (syncDirty) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncPlayersToCloud, 0);
    return;
  }
  const versionAtStart = state.syncVersion;
  try {
    const players = await fetchCloudPlayers();
    if (versionAtStart !== state.syncVersion || syncDirty || syncInFlight) return;
    state.players = players;
    state.positions = new Set([...POSITIONS, ...state.players.map((player) => player.POS)]);
    savePlayers({ sync: false });
    renderFilters();
    setFormOptions();
    render();
    setSyncStatus("Synced");
  } catch (error) {
    setSyncStatus("Offline · saved here", true);
    console.error("Could not refresh shared roster:", error);
  }
}

async function syncPlayersToCloud() {
  if (!state.syncReady || !syncDirty || syncInFlight) return;
  syncDirty = false;
  syncInFlight = true;
  const versionAtStart = state.syncVersion;
  const players = JSON.stringify(state.players);
  setSyncStatus("Saving…");
  let succeeded = false;
  try {
    const response = await fetch(`${JSONBIN_API}/b/${JSONBIN_BIN_ID}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: players,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Cloud sync failed (${response.status}).`);
    succeeded = true;
    syncRetryDelay = 5000;
    if (versionAtStart === state.syncVersion) setSyncStatus("Synced");
  } catch (error) {
    syncDirty = true;
    setSyncStatus("Save failed", true);
    console.error("Could not save shared roster:", error);
  } finally {
    syncInFlight = false;
    if (syncDirty) {
      clearTimeout(syncTimer);
      const delay = succeeded ? 0 : syncRetryDelay;
      if (!succeeded) syncRetryDelay = Math.min(syncRetryDelay * 2, 60000);
      syncTimer = setTimeout(syncPlayersToCloud, delay);
    }
  }
}

document.querySelector("#add-player").addEventListener("click", () => {
  setFormOptions();
  elements.playerForm.reset();
  elements.playerForm.elements.ERA.value = "20s";
  elements.playerDialog.showModal();
  elements.playerForm.elements.PLAYER.focus();
});

elements.playerForm.elements.YEAR.addEventListener("input", (event) => {
  const year = Number(event.target.value);
  if (year >= 1900 && year <= 2099) {
    const era = eraForYear(year);
    if (ERAS.includes(era)) elements.playerForm.elements.ERA.value = era;
  }
});

elements.playerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.syncReady) return;
  const form = new FormData(elements.playerForm);
  const player = {
    POS: String(form.get("POS")),
    YEAR: Number(form.get("YEAR")),
    PLAYER: String(form.get("PLAYER")).trim(),
    RT: Number(form.get("RT")),
    TEAM: String(form.get("TEAM")).trim(),
    ERA: String(form.get("ERA")),
  };
  if (!validateImportedPlayers([player])) return;
  state.players.push(player);
  savePlayers();
  state.positions.add(player.POS);
  state.eras.add(player.ERA);
  renderFilters();
  setFormOptions();
  render();
  elements.playerDialog.close();
  notify(`${player.PLAYER} added to the roster`);
});

document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});

elements.teamFilter.addEventListener("input", render);
elements.search.addEventListener("input", render);
document.querySelector("#clear-team").addEventListener("click", () => {
  elements.teamFilter.value = "";
  render();
});
document.querySelector("#clear-filters").addEventListener("click", resetFilters);
document.querySelector("#export-data").addEventListener("click", exportPlayers);
document.querySelector("#import-data").addEventListener("click", () => document.querySelector("#import-file").click());
document.querySelector("#import-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (!state.syncReady) throw new Error("Wait for the roster to finish loading before importing.");
    const players = validateImportedPlayers(JSON.parse(await file.text()));
    if (!window.confirm(`Replace this device's ${state.players.length} players with ${players.length} imported players?`)) return;
    state.players = players;
    savePlayers();
    state.positions = new Set([...POSITIONS, ...state.players.map((player) => player.POS)]);
    renderFilters();
    setFormOptions();
    render();
    notify(`${players.length.toLocaleString()} players imported`);
  } catch (error) {
    notify(error.message);
  } finally {
    event.target.value = "";
  }
});

document.querySelectorAll("th.sortable").forEach((heading) => {
  heading.addEventListener("click", () => {
    const field = heading.dataset.sort;
    if (state.sortBy === field) state.sortDirection *= -1;
    else {
      state.sortBy = field;
      state.sortDirection = field === "RT" || field === "YEAR" ? -1 : 1;
    }
    render();
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !elements.playerDialog.open &&
      !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});

window.addEventListener("focus", refreshCloudPlayers);

loadPlayers().catch((error) => {
  elements.saveStatus.textContent = "Data could not be loaded";
  elements.table.replaceChildren();
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = 7;
  cell.className = "empty-row";
  cell.textContent = error.message;
  row.append(cell);
  elements.table.append(row);
  console.error(error);
});
