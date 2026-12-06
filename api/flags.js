// GET /api/flags: the site's public feature flags for js/flags.js. Read from Vercel env on every request
// (no-store), so flipping a flag in Vercel takes effect on the next deploy without touching any page.
// Only the exact string "true" turns a flag on; missing, empty or anything else is off.
const on = (v) => String(v == null ? '' : v).trim().toLowerCase() === 'true';

function readFlags(env = process.env) {
  return {
    smartplayaiLive: on(env.SMARTPLAYAI_LIVE),
    caseStudyPublic: on(env.CASE_STUDY_PUBLIC),
    textIntake: on(env.TEXT_INTAKE_ENABLED),
  };
}

module.exports = function flags(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end(JSON.stringify({ message: 'Method not allowed' }));
  }
  res.statusCode = 200;
  res.end(JSON.stringify(readFlags()));
};
module.exports.readFlags = readFlags;
module.exports.on = on;
