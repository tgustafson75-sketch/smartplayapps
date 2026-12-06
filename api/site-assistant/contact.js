// POST /api/site-assistant/contact: Aiva's "Leave your details" on smartplayapps.com (forwarded; emailed to
// tim@smartplayapps.com by the shared sender).
const { forward } = require('../../lib/assistant-proxy.js');
module.exports = (req, res) => forward(req, res, '/api/site-assistant/contact', 'POST', { ok: false, message: 'That did not send. Please email or call us instead.' });
