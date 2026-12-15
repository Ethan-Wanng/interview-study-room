package store

import "sync"

type Order struct {
	Item   string
	Status string
	Days   int
}
type UserCfg struct {
	Provider   string
	APIKey     string
	DailyLimit int
	Used       int
}

var (
	OrderMu sync.Mutex
	Orders  = map[string]Order{
		"ORD-1001": {"机械键盘 K8", "运输中", 0},
		"ORD-1002": {"降噪耳机 Pro", "已签收", 3},
		"ORD-1003": {"蓝牙音箱 S1", "已签收", 12},
	}
	UserConfigs = map[string]*UserCfg{}
)
