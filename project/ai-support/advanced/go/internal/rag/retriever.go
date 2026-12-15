package rag

import (
	"encoding/json"
	"os"
	"sort"
	"strings"
)

type KBDoc struct {
	ID       string   `json:"id"`
	Title    string   `json:"title"`
	Keywords []string `json:"keywords"`
	Content  string   `json:"content"`
}

func LoadKB() []KBDoc {
	b, err := os.ReadFile("data/kb.json")
	if err != nil {
		return nil
	}
	var docs []KBDoc
	_ = json.Unmarshal(b, &docs)
	return docs
}

func Retrieve(q string) []KBDoc {
	type item struct {
		doc  KBDoc
		hits int
	}
	var scored []item
	for _, d := range LoadKB() {
		h := 0
		for _, kw := range d.Keywords {
			if strings.Contains(q, kw) {
				h++
			}
		}
		if h > 0 {
			scored = append(scored, item{d, h})
		}
	}
	sort.Slice(scored, func(i, j int) bool { return scored[i].hits > scored[j].hits })
	out := make([]KBDoc, 0, len(scored))
	for _, s := range scored {
		out = append(out, s.doc)
	}
	return out
}
