package store

import "sync"

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

var (
	sessMu   sync.RWMutex
	sessions = map[string][]Message{}
)

func GetSession(sid string) []Message {
	sessMu.RLock()
	defer sessMu.RUnlock()
	return append([]Message(nil), sessions[sid]...)
}

func AppendSession(sid, userMsg, reply string, maxItems int) {
	sessMu.Lock()
	defer sessMu.Unlock()
	list := append(sessions[sid], Message{Role: "user", Content: userMsg}, Message{Role: "assistant", Content: reply})
	if len(list) > maxItems {
		list = list[len(list)-maxItems:]
	}
	sessions[sid] = list
}

func ClearSession(sid string) {
	sessMu.Lock()
	defer sessMu.Unlock()
	delete(sessions, sid)
}
