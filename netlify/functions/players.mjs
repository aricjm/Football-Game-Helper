const JSONBIN_API = "https://api.jsonbin.io/v3";
const MAX_PLAYERS = 10000;
const VALID_POSITIONS = new Set(["QB", "RB", "WR", "TE", "DEF", "WF", "RS"]);
const VALID_ERAS = new Set(["60s", "70s", "80s", "90s", "00s", "10s", "20s"]);

function response(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers,
    },
    body: body === null ? "" : JSON.stringify(body),
  };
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

function allowedOriginHeaders(origin, allowedOrigin) {
  if (!origin || origin !== allowedOrigin) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

async function jsonbinRequest(path, env, options = {}) {
  const result = await fetch(`${JSONBIN_API}${path}`, {
    ...options,
    headers: {
      "X-Master-Key": env.JSONBIN_MASTER_KEY,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const body = await result.json().catch(() => ({}));
  if (!result.ok) {
    throw new Error(typeof body.message === "string" ? body.message : `JSONBin returned ${result.status}.`);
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
  await jsonbinRequest(`/b/${binId}`, env, {
    method: "PUT",
    body: JSON.stringify(players),
  });
}

export async function handler(event) {
  if (!process.env.JSONBIN_MASTER_KEY || !process.env.JSONBIN_BIN_ID || !process.env.SYNC_TOKEN || !process.env.ALLOWED_ORIGIN) {
    return response(500, { error: "The Netlify Function is not fully configured." });
  }

  const headers = event.headers || {};
  const origin = headers.origin || headers.Origin || "";
  const corsHeaders = allowedOriginHeaders(origin, process.env.ALLOWED_ORIGIN);
  if (!corsHeaders) return response(403, { error: "This app origin is not allowed." });

  if (event.httpMethod === "OPTIONS") return response(204, null, corsHeaders);
  if (!["GET", "PUT"].includes(event.httpMethod)) {
    return response(405, { error: "Method not allowed." }, corsHeaders);
  }
  const authorization = headers.authorization || headers.Authorization;
  if (authorization !== `Bearer ${process.env.SYNC_TOKEN}`) {
    return response(401, { error: "The sync passcode is incorrect." }, corsHeaders);
  }

  try {
    if (event.httpMethod === "GET") {
      return response(200, { players: await readPlayers(process.env) }, corsHeaders);
    }

    let body;
    try {
      body = JSON.parse(event.body || "");
    } catch {
      return response(400, { error: "Request body must be valid JSON." }, corsHeaders);
    }
    if (!validatePlayers(body.players)) {
      return response(400, { error: "Player data is invalid or exceeds the supported size." }, corsHeaders);
    }

    await writePlayers(process.env, body.players);
    return response(200, { ok: true }, corsHeaders);
  } catch (error) {
    console.error("JSONBin sync failed:", error);
    return response(502, { error: error.message || "Cloud sync failed." }, corsHeaders);
  }
}
