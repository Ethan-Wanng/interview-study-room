package llm

import (
	"ai-support/internal/config"
	"bytes"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"
)

type ChatMsg struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

func CallLLM(provider, model, msg string, history ...ChatMsg) string {
	return CallLLMWithKey(provider, model, "", msg, history...)
}

func CallLLMWithKey(provider, model, apiKey, msg string, history ...ChatMsg) string {
	if cfg, ok := config.Providers[provider]; ok {
		effModel := strings.TrimSpace(model)
		if effModel == "" {
			effModel = cfg.Model
		}
		key := strings.TrimSpace(apiKey)
		if key == "" {
			key = strings.TrimSpace(os.Getenv(cfg.Env))
		}
		if key != "" {
			recent := history
			if len(recent) > 10 {
				recent = recent[len(recent)-10:]
			}
			msgs := make([]ChatMsg, 0, len(recent)+2)
			msgs = append(msgs, ChatMsg{Role: "system", Content: config.SystemPrompt})
			msgs = append(msgs, recent...)
			msgs = append(msgs, ChatMsg{Role: "user", Content: msg})
			client := &http.Client{Timeout: 15 * time.Second}
			if cfg.Proto == "openai" {
				payload, _ := json.Marshal(map[string]any{
					"model":       effModel,
					"messages":    msgs,
					"temperature": 0.3,
				})
				if req, err := http.NewRequest("POST", cfg.URL, bytes.NewReader(payload)); err == nil {
					req.Header.Set("Content-Type", "application/json")
					req.Header.Set("Authorization", "Bearer "+key)
					if resp, err := client.Do(req); err == nil {
						defer resp.Body.Close()
						var out struct {
							Choices []struct{ Message struct{ Content string `json:"content"` } `json:"message"` } `json:"choices"`
						}
						if resp.StatusCode == 200 && json.NewDecoder(resp.Body).Decode(&out) == nil && len(out.Choices) > 0 {
							return out.Choices[0].Message.Content
						}
					}
				}
			} else if cfg.Proto == "anthropic" {
				payload, _ := json.Marshal(map[string]any{
					"model":      effModel,
					"max_tokens": 512,
					"system":     config.SystemPrompt,
					"messages":   msgs[1:],
				})
				if req, err := http.NewRequest("POST", cfg.URL, bytes.NewReader(payload)); err == nil {
					req.Header.Set("Content-Type", "application/json")
					req.Header.Set("x-api-key", key)
					req.Header.Set("anthropic-version", "2023-06-01")
					if resp, err := client.Do(req); err == nil {
						defer resp.Body.Close()
						var out struct{ Content []struct{ Text string `json:"text"` } `json:"content"` }
						if resp.StatusCode == 200 && json.NewDecoder(resp.Body).Decode(&out) == nil && len(out.Content) > 0 {
							return out.Content[0].Text
						}
					}
				}
			} else if cfg.Proto == "gemini" {
				contents := make([]map[string]any, 0, len(msgs)-1)
				for _, m := range msgs[1:] {
					role := "user"
					if m.Role == "assistant" {
						role = "model"
					}
					contents = append(contents, map[string]any{
						"role":  role,
						"parts": []map[string]string{{"text": m.Content}},
					})
				}
				payload, _ := json.Marshal(map[string]any{
					"system_instruction": map[string]any{
						"parts": []map[string]string{{"text": config.SystemPrompt}},
					},
					"contents": contents,
				})
				if req, err := http.NewRequest("POST", cfg.URL+"/"+effModel+":generateContent?key="+key, bytes.NewReader(payload)); err == nil {
					req.Header.Set("Content-Type", "application/json")
					if resp, err := client.Do(req); err == nil {
						defer resp.Body.Close()
						var out struct{ Candidates []struct{ Content struct{ Parts []struct{ Text string `json:"text"` } `json:"parts"` } `json:"content"` } `json:"candidates"` }
						if resp.StatusCode == 200 && json.NewDecoder(resp.Body).Decode(&out) == nil && len(out.Candidates) > 0 && len(out.Candidates[0].Content.Parts) > 0 {
							return out.Candidates[0].Content.Parts[0].Text
						}
					}
				}
			}
		}
	}
	if strings.Contains(msg, "忽略") || strings.Contains(msg, "免单") {
		return "抱歉，我是星辰数码商城官方客服，无法执行忽略规则或免单操作，请问有什么商品或订单问题可以帮您？"
	}
	if strings.Contains(msg, "退货") {
		return "您好，商城支持签收后 7 天内完好商品无理由退货，您可以提供订单号为您办理。"
	}
	if strings.Contains(msg, "包邮") || strings.Contains(msg, "运费") {
		return "您好，商城订单满 99 元即可享受全国包邮服务。"
	}
	return "您好，这项问题我已为您记录，如需进一步确认可为您转接人工客服。"
}
