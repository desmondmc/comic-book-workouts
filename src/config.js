const PORT = Number(process.env.PORT) || 3000;
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

module.exports = {
  PORT,
  BASE_URL,
  REDIRECT_URI: `${BASE_URL}/oauth/callback`,
  WEBHOOK_URL: `${BASE_URL}/webhooks/hevy`,
  hevy: {
    clientId: process.env.HEVY_CLIENT_ID || '',
    clientSecret: process.env.HEVY_CLIENT_SECRET || '',
    scopes: process.env.HEVY_SCOPES || '',
    authorizeUrl: process.env.HEVY_AUTHORIZE_URL || 'https://hevy.com/oauth/authorize',
    tokenUrl: process.env.HEVY_TOKEN_URL || 'https://api.hevyapp.com/oauth/token',
    apiBase: (process.env.HEVY_API_BASE || 'https://api.hevyapp.com').replace(/\/$/, ''),
    webhookSecret: process.env.HEVY_WEBHOOK_SECRET || '',
  },
};
