package service

import (
	"ai-support/internal/guard"
	"fmt"
	"regexp"
	"strings"
)

var copilotOrderRe = regexp.MustCompile(`ORD-\d+`)

func BuildHandoff(msgs []map[string]any) map[string]any {
	piiMasked := false
	var oid any = nil
	parts := make([]string, 0, len(msgs))
	for _, m := range msgs {
		role, _ := m["role"].(string)
		if role == "" {
			role = "user"
		}
		raw, _ := m["content"].(string)
		if f := copilotOrderRe.FindString(raw); f != "" {
			oid = f
		}
		safe, hit := guard.MaskPII(raw)
		if hit {
			piiMasked = true
		}
		parts = append(parts, fmt.Sprintf("%s: %s", role, safe))
	}
	label := "当前订单"
	if s, ok := oid.(string); ok && s != "" {
		label = s
	}
	return map[string]any{
		"masked_summary": strings.Join(parts, " | "),
		"pii_masked":     piiMasked,
		"order_id":       oid,
		"suggested_replies": []string{
			"您好，我是人工专员，已收到您关于 " + label + " 的工单上下文，无需重复阐述。",
			"正在为您加急跟进 " + label + "，预计很快同步给您确认方案。",
		},
	}
}
