// POST /api/site-assistant: Aiva's chat on smartplayapps.com, forwarded to smartplayai.com (lib/assistant-proxy.js).
const { forward } = require('../../lib/assistant-proxy.js');
module.exports = (req, res) => forward(req, res, '/api/site-assistant', 'POST', { reply: 'Aiva is unavailable right now. Please call (951) 230-8286 or use the contact form.', sources: [], next: [], kind: 'error' });
