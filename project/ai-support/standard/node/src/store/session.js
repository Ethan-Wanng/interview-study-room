const SESSIONS = new Map();

function getHistory(sessionId) {
  return [...(SESSIONS.get(sessionId) || [])];
}
function appendMessages(sessionId, userMsg, reply, maxItems = 10) {
  const hist = SESSIONS.get(sessionId) || [];
  hist.push({ role: "user", content: userMsg }, { role: "assistant", content: reply });
  SESSIONS.set(sessionId, hist.slice(-maxItems));
}
function clearSession(sessionId) { SESSIONS.delete(sessionId); }
module.exports = { getHistory, appendMessages, clearSession };
