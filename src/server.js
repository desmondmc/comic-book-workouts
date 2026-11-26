const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');

const config = require('./config');
const hevy = require('./hevy');
const store = require('./store');
const comic = require('./comic');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Pending OAuth `state` values (CSRF protection). In-memory, expire after 10 min.
const pendingStates = new Map();
const STATE_TTL_MS = 10 * 60 * 1000;

// ---------- Landing page ----------
app.get('/', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));
app.use(express.static(PUBLIC_DIR));
app.use('/images', express.static(comic.IMAGES_DIR, { maxAge: '7d' }));

app.get('/api/status', (req, res) => {
  const conn = store.getConnection();
  res.json({
    connected: Boolean(conn),
    connectedAt: conn?.connectedAt || null,
    workouts: store.listWorkouts().map(({ raw, ...w }) => w),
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
  return true;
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

// Workouts currently being processed, so duplicate webhook deliveries don't
// trigger a second (paid) image generation.
const inFlight = new Set();

async function handleWorkoutCreated(workoutId) {
  if (inFlight.has(workoutId) || store.getWorkout(workoutId)?.imageUrl) {
    console.log(`[webhook] workout ${workoutId} already handled, skipping`);
    return;
  }
  inFlight.add(workoutId);
  try {
    console.log(`[webhook] workout created: ${workoutId}`);
    const response = await hevy.getWorkout(workoutId);
    const workout = response.workout || response;

    store.addWorkout({
      id: workoutId,
      title: workout.title || 'Untitled workout',
      receivedAt: new Date().toISOString(),
      imageStatus: 'generating',
      raw: workout,
    });

    let image;
    try {
      const { buffer, url } = await comic.generateWorkoutComic(workoutId, workout);
      image = buffer;
      store.updateWorkout(workoutId, { imageUrl: url, imageStatus: 'ready' });
      console.log(`[webhook] comic image saved for ${workoutId}: ${url}`);
    } catch (err) {
      store.updateWorkout(workoutId, { imageStatus: 'failed', imageError: err.message });
      throw err;
    }

    try {
      await hevy.attachWorkoutImage(workoutId, image);
      store.updateWorkout(workoutId, { hevyUpload: 'uploaded' });
      console.log(`[webhook] comic image uploaded to Hevy workout ${workoutId}`);
    } catch (err) {
      store.updateWorkout(workoutId, { hevyUpload: 'failed', hevyUploadError: err.message });
      throw err;
    }
  } finally {
    inFlight.delete(workoutId);
  }
}

app.listen(config.PORT, () => {
  console.log(`Comic Book Hevy Workouts running at ${config.BASE_URL}`);
  console.log(`  OAuth redirect URL: ${config.REDIRECT_URI}`);
  console.log(`  Webhook URL:        ${config.WEBHOOK_URL}`);
});
