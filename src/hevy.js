const config = require('./config');
const store = require('./store');

function buildAuthorizeUrl(state) {
  const url = new URL(config.hevy.authorizeUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', config.hevy.clientId);
  url.searchParams.set('redirect_uri', config.REDIRECT_URI);
  url.searchParams.set('state', state);
  if (config.hevy.scopes) url.searchParams.set('scope', config.hevy.scopes);
  return url.toString();
}

async function requestToken(params) {
  const res = await fetch(config.hevy.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: config.hevy.clientId,
      client_secret: config.hevy.clientSecret,
      ...params,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Token request failed (${res.status}): ${JSON.stringify(body)}`);
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || null,
    expiresAt: body.expires_in ? Date.now() + body.expires_in * 1000 : null,
    scope: body.scope || null,
    connectedAt: new Date().toISOString(),
  };
}

function exchangeCode(code) {
  return requestToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.REDIRECT_URI,
  });
}

async function getAccessToken() {
  const conn = store.getConnection();
  if (!conn) throw new Error('Not connected to Hevy');

  const expiringSoon = conn.expiresAt && conn.expiresAt - Date.now() < 60_000;
  if (expiringSoon && conn.refreshToken) {
    const refreshed = await requestToken({
      grant_type: 'refresh_token',
      refresh_token: conn.refreshToken,
    });
    const updated = { ...conn, ...refreshed, refreshToken: refreshed.refreshToken || conn.refreshToken };
    store.setConnection(updated);
    return updated.accessToken;
  }
  return conn.accessToken;
}

async function getWorkout(workoutId) {
  const token = await getAccessToken();
  const res = await fetch(`${config.hevy.apiBase}/v1/workouts/${encodeURIComponent(workoutId)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Fetching workout ${workoutId} failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

/**
 * Uploads a JPEG image to the workout in Hevy.
 * `image` is a Buffer containing JPEG data.
 */
async function attachWorkoutImage(workoutId, image) {
  const token = await getAccessToken();
  const res = await fetch(`${config.hevy.apiBase}/v1/workouts/${encodeURIComponent(workoutId)}/images`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/jpeg',
      Accept: 'application/json',
    },
    body: image,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Uploading image for workout ${workoutId} failed (${res.status}): ${text}`);
  }
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

module.exports = { buildAuthorizeUrl, exchangeCode, getWorkout, attachWorkoutImage };
