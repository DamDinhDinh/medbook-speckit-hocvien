const authPolicy = require("../config/authPolicy");
const authService = require("../services/authService");

async function demoAuth(req, res, next) {
  try {
    if (authPolicy.AUTH_MODE === "secure") {
      // SA-BR-01: không nhìn tới X-Demo-User-Id.
      req.user = await require("../services/secureAuthService").authenticate(req.header("Authorization"));
      return next();
    }
    req.user = await authService.authenticateByHeader(req.header("X-Demo-User-Id"));
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { demoAuth };
