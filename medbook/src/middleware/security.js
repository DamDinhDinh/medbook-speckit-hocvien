const { httpError } = require("../errors");

// SA-BR-14
function securityHeaders(req, res, next) {
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  if (req.path.startsWith("/api")) res.set("Cache-Control", "no-store");
  next();
}

// SA-BR-12: cửa sổ 1 phút theo IP, giữ trong bộ nhớ.
function rateLimit(limit) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const entry = hits.get(req.ip);
    if (!entry || now - entry.start >= 60_000) {
      if (hits.size > 10_000) hits.clear();
      hits.set(req.ip, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    return entry.count > limit ? next(httpError(429, "Quá nhiều yêu cầu, vui lòng thử lại sau")) : next();
  };
}

module.exports = { securityHeaders, rateLimit };
