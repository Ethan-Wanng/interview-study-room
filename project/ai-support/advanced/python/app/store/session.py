_SESSIONS: dict[str, list[dict]] = {}

def get_history(session_id: str) -> list[dict]:
    return list(_SESSIONS.get(session_id, []))

def append_messages(session_id: str, user_msg: str, reply: str, max_items: int = 10):
    hist = _SESSIONS.setdefault(session_id, [])
    hist.extend([{"role": "user", "content": user_msg}, {"role": "assistant", "content": reply}])
    if len(hist) > max_items:
        _SESSIONS[session_id] = hist[-max_items:]

def clear_session(session_id: str):
    _SESSIONS.pop(session_id, None)
