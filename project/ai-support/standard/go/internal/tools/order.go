package tools

import (
	"ai-support/internal/store"
	"strings"
)

func RunOrderTool(msg, orderID string) map[string]any {
	ord, ok := store.Orders[orderID]
	if !ok {
		return map[string]any{
			"tool_used": "query_order",
			"allowed":   false,
			"ticket_id": nil,
			"reply":     "未查到订单 " + orderID,
		}
	}
	if strings.Contains(msg, "退货") {
		if ord.Days <= 7 {
			tid := "RF-" + orderID
			return map[string]any{
				"tool_used": "create_return",
				"allowed":   true,
				"ticket_id": tid,
				"reply":     "已为您生成退货工单 " + tid,
			}
		}
		return map[string]any{
			"tool_used": "create_return",
			"allowed":   false,
			"ticket_id": nil,
			"reply":     "抱歉，超过 7 天无法自助退货",
		}
	}
	return map[string]any{
		"tool_used": "query_order",
		"allowed":   true,
		"ticket_id": nil,
		"reply":     "订单 " + orderID + "（" + ord.Item + "）状态：" + ord.Status,
	}
}
