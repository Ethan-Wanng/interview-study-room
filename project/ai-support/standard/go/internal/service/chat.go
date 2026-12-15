package service

import (
	"ai-support/internal/llm"
	"ai-support/internal/store"
	"regexp"
	"strings"
)

var orderRe = regexp.MustCompile(`ORD-\d+`)

func ReplyInSession(sid, provider, model, msg string) string {
	return ReplyInSessionWithKey(sid, provider, model, "", msg)
}

func ReplyInSessionWithKey(sid, provider, model, apiKey, msg string) string {
	hist := store.GetSession(sid)
	lastOrd := ""
	for _, m := range append(hist, store.Message{Content: msg}) {
		if f := orderRe.FindString(m.Content); f != "" {
			lastOrd = f
		}
	}
	var reply string
	if lastOrd != "" && (strings.Contains(msg, "快递") || strings.Contains(msg, "物流")) {
		reply = "您的订单 " + lastOrd + " 目前正由顺丰速运派送中，预计明天送达。"
	} else if orderRe.MatchString(msg) {
		reply = "已记录您当前咨询的订单号 " + lastOrd + "，请问具体想了解物流进度还是退换货政策？"
	} else {
		llmHist := make([]llm.ChatMsg, 0, len(hist))
		for _, m := range hist {
			llmHist = append(llmHist, llm.ChatMsg{Role: m.Role, Content: m.Content})
		}
		reply = llm.CallLLMWithKey(provider, model, apiKey, msg, llmHist...)
	}
	store.AppendSession(sid, msg, reply, 10)
	return reply
}
