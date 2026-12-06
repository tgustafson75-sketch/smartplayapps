// GET /api/site-assistant/config: whether Aiva's chat button shows on smartplayapps.com (forwarded).
const { forward } = require('../../lib/assistant-proxy.js');
module.exports = (req, res) => forward(req, res, '/api/site-assistant/config?site=smartplayapps', 'GET', { enabled: false, capped: false, rive: false });
