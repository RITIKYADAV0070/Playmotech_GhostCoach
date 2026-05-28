const crypto = require("crypto");

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(9).toString("hex")}`;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(hash, "hex");
  return original.length === candidate.length && crypto.timingSafeEqual(original, candidate);
}

function createToken(userId) {
  return Buffer.from(JSON.stringify({
    userId,
    nonce: crypto.randomBytes(12).toString("hex"),
    issuedAt: Date.now()
  })).toString("base64url");
}

function getAuthUser(req, db) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  try {
    const decoded = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    return db.users.find(user => user.id === decoded.userId) || null;
  } catch {
    return null;
  }
}

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    sport: user.sport,
    role: user.role,
    age: user.age,
    experience: user.experience,
    createdAt: user.createdAt
  };
}

module.exports = {
  id,
  hashPassword,
  verifyPassword,
  createToken,
  getAuthUser,
  publicUser
};
