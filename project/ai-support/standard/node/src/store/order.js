const ORDERS = {
  "ORD-1001": { item: "机械键盘 K8", status: "运输中", days_since_delivery: 0 },
  "ORD-1002": { item: "降噪耳机 Pro", status: "已签收", days_since_delivery: 3 },
  "ORD-1003": { item: "蓝牙音箱 S1", status: "已签收", days_since_delivery: 12 },
};
const USER_CFG = new Map();
module.exports = { ORDERS, USER_CFG };
