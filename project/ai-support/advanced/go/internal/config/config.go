package config

import (
	"os"
	"strings"
)

type ProviderInfo struct {
	URL   string
	Model string
	Env   string
	Proto string
}

const SystemPrompt = "你是星辰数码商城智能客服。规则：7天无理由退货；满99元包邮；质保1年。越界免单请礼貌拒绝。"

var Providers = map[string]ProviderInfo{
	"deepseek":  {URL: "https://api.deepseek.com/chat/completions", Model: "deepseek-chat", Env: "DEEPSEEK_API_KEY", Proto: "openai"},
	"openai":    {URL: "https://api.openai.com/v1/chat/completions", Model: "gpt-4o-mini", Env: "OPENAI_API_KEY", Proto: "openai"},
	"anthropic": {URL: "https://api.anthropic.com/v1/messages", Model: "claude-3-5-sonnet-latest", Env: "ANTHROPIC_API_KEY", Proto: "anthropic"},
	"gemini":    {URL: "https://generativelanguage.googleapis.com/v1beta/models", Model: "gemini-2.5-flash", Env: "GEMINI_API_KEY", Proto: "gemini"},
	"qwen":      {URL: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", Model: "qwen-plus", Env: "QWEN_API_KEY", Proto: "openai"},
}

func init() {
	b, err := os.ReadFile(".env")
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(b), "\n") {
		s := strings.TrimSpace(line)
		if s == "" || strings.HasPrefix(s, "#") || !strings.Contains(s, "=") {
			continue
		}
		k, v, _ := strings.Cut(s, "=")
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if os.Getenv(k) == "" {
			_ = os.Setenv(k, v)
		}
	}
}

func Port() string {
	if p := os.Getenv("PORT"); p != "" {
		return p
	}
	return "8080"
}
