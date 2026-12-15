package llm

import "strings"

func ValidImageURL(u string) bool {
	return strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "data:image/")
}

func AssessDamage(img, desc string) map[string]any {
	text := strings.ToLower(img + " " + desc)
	for _, k := range []string{"severe", "crack", "碎", "断", "进水", "损坏"} {
		if strings.Contains(text, k) {
			return map[string]any{
				"damage_level": "severe",
				"action":       "free_replace",
				"compensation": 299,
				"reply":        "检测到重度破损，为您核准免费换新（299 元）。",
			}
		}
	}
	for _, k := range []string{"minor", "划痕", "压痕", "掉漆"} {
		if strings.Contains(text, k) {
			return map[string]any{
				"damage_level": "minor",
				"action":       "coupon",
				"compensation": 30,
				"reply":        "识别为轻微瑕疵，为您发放 30 元礼券。",
			}
		}
	}
	return map[string]any{
		"damage_level": "none",
		"action":       "manual_review",
		"compensation": 0,
		"reply":        "无法确认明确破损，已转人工复核。",
	}
}
