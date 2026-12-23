const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  const [, saltHex, keyHex] = String(stored || "").split("$");
  // Không có hash vẫn chạy scrypt để thời gian phản hồi không tố cáo email lạ.
  const key = await scrypt(password, saltHex ? Buffer.from(saltHex, "hex") : "no-account", 64);
  if (!keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}

const generateCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
const randomToken = () => crypto.randomBytes(32).toString("base64url");
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const hmacSha256 = (secret, value) => crypto.createHmac("sha256", secret).update(value).digest("hex");

function sameHex(a, b) {
  const x = Buffer.from(String(a), "hex");
  const y = Buffer.from(String(b), "hex");
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

module.exports = { hashPassword, verifyPassword, generateCode, randomToken, sha256, hmacSha256, sameHex };
