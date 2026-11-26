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
    tokenUrl: process.env.HEVY_TOKEN_URL || 'https://hevy.com/api/token',
    apiBase: (process.env.HEVY_API_BASE || 'https://api.hevyapp.com').replace(/\/$/, ''),
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    imageModel: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2',
    imageSize: process.env.OPENAI_IMAGE_SIZE || '1024x1024',
  },
};
