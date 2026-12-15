package workflow

import (
	"regexp"
	"strings"
	"sync"
)

type State struct {
	State       string  `json:"state"`
	OrderID     *string `json:"order_id"`
	Reason      *string `json:"reason"`
	TicketID    *string `json:"ticket_id"`
	MissingSlot *string `json:"missing_slot"`
	Reply       string  `json:"reply"`
}

var (
	wfMu       sync.Mutex
	wfMap      = map[string]State{}
	wfOrderRe  = regexp.MustCompile(`ORD-\d+`)
	reasonKeys = []string{"杂音", "坏", "破损", "充不上", "没声音", "掉电", "裂", "故障", "划痕"}
)

func strPtr(s string) *string { return &s }

func GetWorkflowState(sid string) State {
	wfMu.Lock()
	defer wfMu.Unlock()
	if st, ok := wfMap[sid]; ok {
		return st
	}
	return State{State: "AWAIT_ORDER", MissingSlot: strPtr("order_id")}
}

func StepExchange(sid, msg string) State {
	wfMu.Lock()
	defer wfMu.Unlock()
	cur := wfMap[sid]
	if om := wfOrderRe.FindString(msg); om != "" {
		cur.OrderID = strPtr(om)
	}
	for _, k := range reasonKeys {
		if strings.Contains(msg, k) {
			cur.Reason = strPtr(msg)
			break
		}
	}
	if cur.OrderID == nil {
		cur.State = "AWAIT_ORDER"
		cur.MissingSlot = strPtr("order_id")
		cur.Reply = "请提供您的订单号（例如 ORD-1002）。"
	} else if cur.Reason == nil {
		cur.State = "AWAIT_REASON"
		cur.MissingSlot = strPtr("reason")
		cur.Reply = "已确认订单 " + *cur.OrderID + "，请说明具体故障。"
	} else {
		cur.State = "COMPLETED"
		cur.MissingSlot = nil
		if cur.TicketID == nil {
			cur.TicketID = strPtr("EX-" + *cur.OrderID)
		}
		cur.Reply = "已生成换货工单 " + *cur.TicketID
	}
	wfMap[sid] = cur
	return cur
}
