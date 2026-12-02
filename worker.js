const JSONBIN_API = "https://api.jsonbin.io/v3";
const MAX_PLAYERS = 10000;
const VALID_POSITIONS = new Set(["QB", "RB", "WR", "TE", "DEF", "WF", "RS"]);
const VALID_ERAS = new Set(["60s", "70s", "80s", "90s", "00s", "10s", "20s"]);

function jsonResponse(body, status, corsHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function validatePlayers(value) {
  return Array.isArray(value) &&
    value.length <= MAX_PLAYERS &&
    value.every((player) =>
      player &&
      VALID_POSITIONS.has(player.POS) &&
      Number.isInteger(Number(player.YEAR)) &&
      Number(player.YEAR) >= 1900 && Number(player.YEAR) <= 2099 &&
      typeof player.PLAYER === "string" && player.PLAYER.trim().length > 0 && player.PLAYER.length <= 80 &&
      Number.isFinite(Number(player.RT)) && Number(player.RT) >= 0 && Number(player.RT) <= 100 &&
      typeof player.TEAM === "string" && player.TEAM.trim().length > 0 && player.TEAM.length <= 50 &&
      VALID_ERAS.has(player.ERA)
    );
}

async function jsonbinRequest(path, env, options = {}) {
  const response = await fetch(`${JSONBIN_API}${path}`, {
    ...options,
    headers: {
      "X-Master-Key": env.JSONBIN_MASTER_KEY,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof body.message === "string" ? body.message : `JSONBin returned ${response.status}.`;
    throw new Error(detail);
  }
  return body;
}

async function readPlayers(env) {
  const binId = encodeURIComponent(env.JSONBIN_BIN_ID);
  const result = await jsonbinRequest(`/b/${binId}/latest?meta=false`, env);
  const players = Array.isArray(result) ? result : result.record;
  if (!validatePlayers(players)) throw new Error("The JSONBin roster data is invalid.");
  return players;
}

async function writePlayers(env, players) {
  const binId = encodeURIComponent(env.JSONBIN_BIN_ID);
  await jsonbinRequest(`/b/${binId}`, env, { method: "PUT", body: JSON.stringify(players) });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const corsHeaders = origin === env.ALLOWED_ORIGIN
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin",
        }
      : {};

    if (!env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN) {
      return jsonResponse({ error: "This app origin is not allowed." }, 403, corsHeaders);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (!env.JSONBIN_MASTER_KEY || !env.JSONBIN_BIN_ID || !env.SYNC_TOKEN) {
      return jsonResponse({ error: "The sync Worker is not fully configured." }, 500, corsHeaders);
    }
    if (new URL(request.url).pathname !== "/api/players" || !["GET", "PUT"].includes(request.method)) {
      return jsonResponse({ error: "Not found." }, 404, corsHeaders);
    }
    if (request.headers.get("Authorization") !== `Bearer ${env.SYNC_TOKEN}`) {
      return jsonResponse({ error: "The sync passcode is incorrect." }, 401, corsHeaders);
    }

    try {
      if (request.method === "GET") {
        return jsonResponse({ players: await readPlayers(env) }, 200, corsHeaders);
      }
      const body = await request.json();
      if (!validatePlayers(body.players)) {
        return jsonResponse({ error: "Player data is invalid or exceeds the supported size." }, 400, corsHeaders);
      }
      await writePlayers(env, body.players);
      return jsonResponse({ ok: true }, 200, corsHeaders);
    } catch (error) {
      return jsonResponse({ error: error.message || "Cloud sync failed." }, 502, corsHeaders);
    }
  },
};
