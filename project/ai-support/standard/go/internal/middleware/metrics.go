package middleware

import "sync"

var (
	metMu         sync.Mutex
	totalReqs     int
	transferCount int
)

func RecordRequest(transferred bool) {
	metMu.Lock()
	defer metMu.Unlock()
	totalReqs++
	if transferred {
		transferCount++
	}
}

func MetricsSnapshot() map[string]any {
	metMu.Lock()
	defer metMu.Unlock()
	return map[string]any{
		"status":               "healthy",
		"total_requests":       totalReqs,
		"transfer_human_count": transferCount,
	}
}
