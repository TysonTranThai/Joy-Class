// Cross-device settings and teacher question banks, stored in the D1 table `kv`.
// GET  /api/state            -> { key: value, ... } for every synced key
// PUT  /api/state {key,value} -> saves one synced key (value is a string, as in localStorage)

const SYNCED_KEYS = [
  'lg_team_count',
  'lg_quiz_claws',
  'lg_lang',
  'lgdemo_perside_v1',
  'lgdemo_vocab_v1',
  'lgdemo_quiz_v1',
];
const MAX_VALUE_CHARS = 2 * 1024 * 1024;

const NO_STORE = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

export async function onRequestGet({ env }) {
  const placeholders = SYNCED_KEYS.map(() => '?').join(',');
  const { results } = await env.DB.prepare(
    `SELECT key, value FROM kv WHERE key IN (${placeholders})`
  ).bind(...SYNCED_KEYS).all();
  const out = {};
  for (const row of results) out[row.key] = row.value;
  return new Response(JSON.stringify(out), { headers: NO_STORE });
}

export async function onRequestPut({ request, env }) {
  let body = null;
  try { body = await request.json(); } catch (e) { body = null; }
  if (!body || !SYNCED_KEYS.includes(body.key) || typeof body.value !== 'string') {
    return new Response(JSON.stringify({ error: 'bad request' }), { status: 400, headers: NO_STORE });
  }
  if (body.value.length > MAX_VALUE_CHARS) {
    return new Response(JSON.stringify({ error: 'value too large' }), { status: 413, headers: NO_STORE });
  }
  await env.DB.prepare(
    `INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(body.key, body.value, Date.now()).run();
  return new Response(JSON.stringify({ ok: true }), { headers: NO_STORE });
}
