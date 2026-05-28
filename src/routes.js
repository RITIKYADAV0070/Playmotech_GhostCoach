const { id, hashPassword, verifyPassword, createToken, getAuthUser, publicUser } = require("./auth");
const { parseBody, sendJson } = require("./http");
const { readDb, writeDb } = require("./storage");
const { analyzeWithGemini, chatWithCoach, validateImage } = require("./ai");

async function handleApi(req, res) {
  const db = readDb();
  const route = new URL(req.url, `http://${req.headers.host}`).pathname;

  try {
    if (route === "/api/register" && req.method === "POST") {
      const body = await parseBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!body.fullName || !email || password.length < 6) {
        return sendJson(res, 400, { error: "Name, valid email, and a 6+ character password are required." });
      }
      if (db.users.some(user => user.email === email)) {
        return sendJson(res, 409, { error: "An account with this email already exists." });
      }
      const user = {
        id: id("user"),
        fullName: String(body.fullName).trim(),
        email,
        passwordHash: hashPassword(password),
        sport: "Cricket",
        role: String(body.role || "Batsman"),
        age: String(body.age || "").trim(),
        experience: String(body.experience || "Beginner"),
        createdAt: new Date().toISOString()
      };
      db.users.push(user);
      writeDb(db);
      return sendJson(res, 201, { token: createToken(user.id), user: publicUser(user) });
    }

    if (route === "/api/login" && req.method === "POST") {
      const body = await parseBody(req);
      const user = db.users.find(item => item.email === String(body.email || "").trim().toLowerCase());
      if (!user || !verifyPassword(String(body.password || ""), user.passwordHash)) {
        return sendJson(res, 401, { error: "Incorrect email or password." });
      }
      return sendJson(res, 200, { token: createToken(user.id), user: publicUser(user) });
    }

    const user = getAuthUser(req, db);
    if (!user) return sendJson(res, 401, { error: "Please log in again." });

    if (route === "/api/me" && req.method === "GET") {
      return sendJson(res, 200, { user: publicUser(user) });
    }

    if (route === "/api/sessions" && req.method === "GET") {
      const sessions = db.sessions
        .filter(session => session.userId === user.id)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return sendJson(res, 200, { sessions });
    }

    if (route === "/api/analyze" && req.method === "POST") {
      const body = await parseBody(req);
      const image = validateImage(body.imageDataUrl);
      if (!image.ok) return sendJson(res, 400, { error: image.error });
      const report = await analyzeWithGemini(user, image);
      const session = {
        id: id("session"),
        userId: user.id,
        imageDataUrl: body.imageDataUrl,
        report,
        createdAt: new Date().toISOString()
      };
      db.sessions.push(session);
      writeDb(db);
      return sendJson(res, 201, { session });
    }

    if (route === "/api/chat" && req.method === "POST") {
      const body = await parseBody(req);
      const message = String(body.message || "").trim();
      const session = db.sessions.find(item => item.id === body.sessionId && item.userId === user.id);
      if (!session || !message) return sendJson(res, 400, { error: "Choose a session and ask a question." });
      const answer = await chatWithCoach(user, session, message);
      const chat = { id: id("chat"), userId: user.id, sessionId: session.id, message, answer, createdAt: new Date().toISOString() };
      db.chats.push(chat);
      writeDb(db);
      return sendJson(res, 201, { chat });
    }

    sendJson(res, 404, { error: "Not found." });
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Something went wrong." });
  }
}

module.exports = {
  handleApi
};
