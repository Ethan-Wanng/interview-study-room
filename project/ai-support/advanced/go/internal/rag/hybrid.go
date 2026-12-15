package rag

import (
	"encoding/json"
	"math"
	"os"
	"sort"
	"strings"
)

type HybridDoc struct {
	ID       string   `json:"id"`
	Title    string   `json:"title"`
	Keywords []string `json:"keywords"`
	Synonyms []string `json:"synonyms"`
	Content  string   `json:"content"`
}

type HybridResult struct {
	ID      string  `json:"id"`
	Title   string  `json:"title"`
	Score   float64 `json:"score"`
	Content string  `json:"content"`
}

func loadHybridKB() []HybridDoc {
	b, err := os.ReadFile("data/kb_hybrid.json")
	if err != nil {
		return nil
	}
	var docs []HybridDoc
	_ = json.Unmarshal(b, &docs)
	return docs
}

func rankIDs(docs []HybridDoc, q string, field func(HybridDoc) []string) []string {
	type pair struct {
		id   string
		hits int
	}
	var list []pair
	for _, d := range docs {
		h := 0
		for _, term := range field(d) {
			if strings.Contains(q, strings.ToLower(term)) {
				h++
			}
		}
		if h > 0 {
			list = append(list, pair{d.ID, h})
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i].hits > list[j].hits })
	out := make([]string, 0, len(list))
	for _, p := range list {
		out = append(out, p.id)
	}
	return out
}

func HybridSearch(query string, minScore float64) []HybridResult {
	q := strings.ToLower(query)
	docs := loadHybridKB()
	byID := map[string]HybridDoc{}
	for _, d := range docs {
		byID[d.ID] = d
	}
	kwRanks := rankIDs(docs, q, func(d HybridDoc) []string { return d.Keywords })
	vecRanks := rankIDs(docs, q, func(d HybridDoc) []string { return d.Synonyms })
	rrf := map[string]float64{}
	for i, id := range kwRanks {
		rrf[id] += 1.0 / float64(60+i+1)
	}
	for i, id := range vecRanks {
		rrf[id] += 1.0 / float64(60+i+1)
	}
	maxRRF := 2.0 / 61.0
	out := make([]HybridResult, 0)
	for id, raw := range rrf {
		score := math.Round(math.Min(1.0, raw/maxRRF)*100) / 100
		if score >= minScore {
			d := byID[id]
			out = append(out, HybridResult{ID: d.ID, Title: d.Title, Score: score, Content: d.Content})
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Score > out[j].Score })
	return out // 返回按 RRF 得分降序排列的候选结果
}
