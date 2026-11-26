const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');

const config = require('./config');
const hevy = require('./hevy');
const store = require('./store');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Pending OAuth `state` values (CSRF protection). In-memory, expire after 10 min.
const pendingStates = new Map();
const STATE_TTL_MS = 10 * 60 * 1000;

// ---------- Landing page ----------
app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
app.use(express.static(PUBLIC_DIR));

app.get('/api/status', (req, res) => {
  const conn = store.getConnection();
  res.json({
    connected: Boolean(conn),
    connectedAt: conn?.connectedAt || null,
    workouts: store.listWorkouts(),
  });
});

// ---------- OAuth ----------
// "Connect to Hevy" button points here.
app.get('/auth/hevy', (req, res) => {
  if (!config.hevy.clientId) {
    return res.status(500).send('HEVY_CLIENT_ID is not configured. See .env.example.');
  }
  const state = crypto.randomBytes(16).toString('hex');
  pendingStates.set(state, Date.now());
  res.redirect(hevy.buildAuthorizeUrl(state));
});

// Redirect URL registered with Hevy.
app.get('/oauth/callback', async (req, res) => {
  const { code, state, error, error_description: errorDescription } = req.query;

  if (error) {
    return res.redirect(`/?error=${encodeURIComponent(errorDescription || error)}`);
  }

  const issuedAt = pendingStates.get(state);
  pendingStates.delete(state);
  if (!issuedAt || Date.now() - issuedAt > STATE_TTL_MS) {
    return res.redirect('/?error=' + encodeURIComponent('Invalid or expired OAuth state. Please try again.'));
  }
  if (!code) {
    return res.redirect('/?error=' + encodeURIComponent('Missing authorization code.'));
  }

  try {
    const connection = await hevy.exchangeCode(code);
    store.setConnection(connection);
    res.redirect('/?connected=1');
  } catch (err) {
    console.error('[oauth] token exchange failed:', err.message);
    res.redirect('/?error=' + encodeURIComponent('Could not connect to Hevy.'));
  }
});

app.post('/auth/disconnect', (req, res) => {
  store.clearConnection();
  res.redirect('/');
});

// ---------- Webhook ----------
function webhookAuthorized(req) {
  const secret = config.hevy.webhookSecret;
  if (!secret) return true;
  const header = req.get('authorization') || '';
  const provided = header.replace(/^Bearer\s+/i, '');
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function extractWorkoutId(body) {
  return body?.workoutId || body?.workout_id || body?.payload?.workoutId || body?.workout?.id || null;
}

// Webhook URL registered with Hevy — called when a workout is created.
app.post('/webhooks/hevy', (req, res) => {
  if (!webhookAuthorized(req)) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  const workoutId = extractWorkoutId(req.body);
  if (!workoutId) {
    console.warn('[webhook] no workout id in payload:', JSON.stringify(req.body));
    return res.status(400).json({ error: 'missing workoutId' });
  }

  // Acknowledge immediately; do the work afterwards so Hevy isn't kept waiting.
  res.status(200).json({ received: true });

  handleWorkoutCreated(workoutId).catch((err) => {
    console.error(`[webhook] failed to handle workout ${workoutId}:`, err.message);
  });
});

async function handleWorkoutCreated(workoutId) {
  console.log(`[webhook] workout created: ${workoutId}`);
  const workout = await hevy.getWorkout(workoutId);

  // TODO: turn the workout into a comic book page here.
  store.addWorkout({
    id: workoutId,
    title: workout.title || workout.workout?.title || 'Untitled workout',
    receivedAt: new Date().toISOString(),
    raw: workout,
  });
  console.log(`[webhook] stored workout ${workoutId}`);
}

app.listen(config.PORT, () => {
  console.log(`Comic Book Hevy Workouts running at ${config.BASE_URL}`);
  console.log(`  OAuth redirect URL: ${config.REDIRECT_URI}`);
  console.log(`  Webhook URL:        ${config.WEBHOOK_URL}`);
});
