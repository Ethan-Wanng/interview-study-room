package cache

import (
	"regexp"
	"strings"
	"sync"
)

var (
	mu       sync.Mutex
	store    = map[string]string{}
	hits     int
	misses   int
	punctRe  = regexp.MustCompile(`[？?！!。，,\s]+`)
	privRe   = regexp.MustCompile(`ORD-\d+|1[3-9]\d{9}`)
)

func LookupOrStore(q string, compute func() string) (string, bool) {
	if privRe.MatchString(q) {
		mu.Lock()
		misses++
		mu.Unlock()
		return compute(), false
	}
	key := punctRe.ReplaceAllString(strings.ToLower(q), "")
	mu.Lock()
	if v, ok := store[key]; ok {
		hits++
		mu.Unlock()
		return v, true
	}
	mu.Unlock()
	ans := compute()
	mu.Lock()
	misses++
	store[key] = ans
	mu.Unlock()
	return ans, false
}

func Stats() map[string]int {
	mu.Lock()
	defer mu.Unlock()
	return map[string]int{"hits": hits, "misses": misses}
}
