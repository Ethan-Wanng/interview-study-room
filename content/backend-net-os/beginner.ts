import type {AiLevel} from '../journey';

export const noLinuxShell:AiLevel={
 id:'no-linux-shell',
 title:'Linux 进程、端口排查与常用命令实战',
 summary:'ps / top / ss / lsof / grep 组合拳定位服务进程、端口占用与日志报错',
 lessons:[
  {
   title:'上线排查第一步：先查进程是否活着、端口归谁',
   body:'服务连不上先别慌着猜代码 Bug，用四条基础 Linux 命令 10 秒看清现场：\n一、`ps -ef | grep app` 或 `pgrep -a app`：看目标进程还在不在、启动参数对不对；\n二、`ss -lntp`（推荐替代老旧的 netstat）：列出当前正在监听的 TCP 端口和背后对应 PID；\n三、`lsof -p <pid>` 或 `ls /proc/<pid>/fd | wc -l`：查清进程打开了多少文件描述符、是否接近 ulimit 上限（Too many open files）；\n四、`tail -n 200 app.log | grep -E "ERROR|panic"`：直击最新错误堆栈。',
   code:`# 线上高频排障四连击
ss -lntp | grep 8080
ps -p 1842 -o pid,ppid,%cpu,%mem,etime,cmd
lsof -p 1842 | wc -l
grep -c "ERROR" /var/log/app/service.log`,
   explain:[
    {at:'ss -lntp | grep 8080',text:'直接通过内核 Netlink 读取监听 socket（-l 监听态、-n 不反解域名、-t TCP、-p 显示进程），比 netstat 快得多。'},
    {at:'ps -p 1842',text:'查看指定 PID 的 CPU、内存占用、已运行时长与完整启动命令。'},
    {at:'lsof -p 1842 | wc -l',text:'统计当前进程持有的文件句柄总数（在 Linux 里 TCP 连接也是文件描述符 fd）。'},
    {at:'grep -c "ERROR"',text:'快速统计错误行出现频次，判断故障是偶发毛刺还是持续爆发。'},
   ],
  },
  {
   title:'进程信号、僵尸进程与标准错误流重定向',
   body:'发版重启不能随便 `kill -9`（SIGKILL 直接强杀会导致正在处理的订单事务和内存缓冲直接断掉）。\n正确信号习惯：\n一、优雅退出用 `SIGTERM (15)`：应用捕获后摘掉负载均衡健康检查、等在途请求处理完再退出；\n二、重载配置常用 `SIGHUP (1)`；实在卡死僵持时才作为最后手段发 `SIGKILL (9)`；\n三、警惕僵尸进程（Stat 为 `Z`）：子进程退出后父进程没调用 `wait()` 回收退码就会长期占着 PID 坑位，通常得重启或修复那个不负责的父进程；\n四、启动命令记得用 `> app.log 2>&1` 把标准错误和标准输出统一落到日志文件。',
  },
  {
   title:'自己动手写：一个端口监听与异常日志扫描器',
   body:'按你选的语言补全 ParseLogStats：遍历模拟的多行服务器日志，按 [LEVEL] 标签统计 ERROR 与 WARN 数量，并提取发生超时的接口路径列表。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 AnalyzeLogs：统计 ERROR 行数与包含 "timeout" 的行路径。',
       '在操场运行校验统计结果。',
      ],
      expect:'errors=2 warns=1 timeouts=[/api/pay /api/order]',
     },
     code:`package main

import (
	"fmt"
	"strings"
)

func AnalyzeLogs(lines []string) (int, int, []string) {
	errs, warns := 0, 0
	var timeouts []string
	// TODO：统计以 "ERROR " 或 "WARN " 开头的行数；若行中含 "timeout" 提取最后一列路径加入 timeouts
	_ = lines
	_ = strings.Fields
	return errs, warns, timeouts
}

func main() {
	logs := []string{
		"INFO 200 /health",
		"WARN slow query /api/list",
		"ERROR timeout /api/pay",
		"ERROR timeout /api/order",
	}
	e, w, ts := AnalyzeLogs(logs)
	fmt.Printf("errors=%d warns=%d timeouts=%v\\n", e, w, ts)
}`,
     explain:[
      {at:'package main',to:'var timeouts []string',text:'定义错误数、告警数及超时路径集合。'},
      {at:'// TODO',to:'return errs, warns, timeouts',text:'TODO：拆分日志字段按级别分类并收集 timeout 路径。'},
      {at:'func main() {',to:'fmt.Printf("errors=%d warns=%d timeouts=%v\\n", e, w, ts)',text:'运行验证扫描输出。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"strings"
)

func AnalyzeLogs(lines []string) (int, int, []string) {
	errs, warns := 0, 0
	var timeouts []string
	for _, ln := range lines {
		fields := strings.Fields(ln)
		if len(fields) == 0 {
			continue
		}
		if fields[0] == "ERROR" {
			errs++
		} else if fields[0] == "WARN" {
			warns++
		}
		if strings.Contains(ln, "timeout") {
			timeouts = append(timeouts, fields[len(fields)-1])
		}
	}
	return errs, warns, timeouts
}

func main() {
	logs := []string{
		"INFO 200 /health",
		"WARN slow query /api/list",
		"ERROR timeout /api/pay",
		"ERROR timeout /api/order",
	}
	e, w, ts := AnalyzeLogs(logs)
	fmt.Printf("errors=%d warns=%d timeouts=%v\\n", e, w, ts)
}`,
      explain:[
       {at:'package main',to:'if len(fields) == 0 {',text:'按空白切分日志字段。'},
       {at:'continue',to:'timeouts = append(timeouts, fields[len(fields)-1])',text:'汇总 ERROR/WARN 频次，并抓取触发 timeout 的接口路径。'},
       {at:'return errs, warns, timeouts',to:'fmt.Printf("errors=%d warns=%d timeouts=%v\\n", e, w, ts)',text:'返回汇总统计并运行校验。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 analyzeLogs：统计 ERROR/WARN 并采集超时接口路径。',
       '在操场运行校验输出。',
      ],
      expect:'errors=2 warns=1 timeouts=[/api/pay, /api/order]',
     },
     code:`import java.util.*;

public class Main {
    static String analyzeLogs(List<String> lines) {
        int errs = 0, warns = 0;
        List<String> timeouts = new ArrayList<>();
        // TODO：按空格分割每行，统计 ERROR / WARN 与含 timeout 的路径
        return "errors=" + errs + " warns=" + warns + " timeouts=" + timeouts;
    }

    public static void main(String[] args) {
        System.out.println(analyzeLogs(List.of(
            "INFO 200 /health",
            "WARN slow query /api/list",
            "ERROR timeout /api/pay",
            "ERROR timeout /api/order"
        )));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return "errors=" + errs + " warns=" + warns + " timeouts=" + timeouts;',text:'TODO：解析日志行汇总告警与超时路径。'},
      {at:'public static void main(',to:'"ERROR timeout /api/order"',text:'运行测试四条日志样例。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static String analyzeLogs(List<String> lines) {
        int errs = 0, warns = 0;
        List<String> timeouts = new ArrayList<>();
        for (String ln : lines) {
            String[] f = ln.trim().split("\\s+");
            if (f.length == 0 || f[0].isEmpty()) continue;
            if ("ERROR".equals(f[0])) errs++;
            else if ("WARN".equals(f[0])) warns++;
            if (ln.contains("timeout")) timeouts.add(f[f.length - 1]);
        }
        return "errors=" + errs + " warns=" + warns + " timeouts=" + timeouts;
    }

    public static void main(String[] args) {
        System.out.println(analyzeLogs(List.of(
            "INFO 200 /health",
            "WARN slow query /api/list",
            "ERROR timeout /api/pay",
            "ERROR timeout /api/order"
        )));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return "errors=" + errs + " warns=" + warns + " timeouts=" + timeouts;',text:'提取级别并过滤包含 timeout 的异常记录。'},
       {at:'public static void main(',to:'"ERROR timeout /api/order"',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 analyze_logs 函数。',
       '在操场运行校验输出。',
      ],
      expect:"(2, 1, ['/api/pay', '/api/order'])",
     },
     code:`def analyze_logs(lines: list[str]):
    errs = warns = 0
    timeouts = []
    # TODO：统计 ERROR/WARN 与含 timeout 的接口路径
    return errs, warns, timeouts

logs = [
    "INFO 200 /health",
    "WARN slow query /api/list",
    "ERROR timeout /api/pay",
    "ERROR timeout /api/order",
]
print(analyze_logs(logs))`,
     explain:[
      {at:'def analyze_logs(',to:'return errs, warns, timeouts',text:'TODO：按级别累加并提取超时路径。'},
      {at:'logs = [',to:'print(analyze_logs(logs))',text:'运行检查输出。'},
     ],
     solution:{
      code:`def analyze_logs(lines: list[str]):
    errs = warns = 0
    timeouts = []
    for ln in lines:
        f = ln.split()
        if not f:
            continue
        if f[0] == "ERROR":
            errs += 1
        elif f[0] == "WARN":
            warns += 1
        if "timeout" in ln:
            timeouts.append(f[-1])
    return errs, warns, timeouts

logs = [
    "INFO 200 /health",
    "WARN slow query /api/list",
    "ERROR timeout /api/pay",
    "ERROR timeout /api/order",
]
print(analyze_logs(logs))`,
      explain:[
       {at:'def analyze_logs(',to:'return errs, warns, timeouts',text:'切分字段并归类 ERROR/WARN 及超时路径。'},
       {at:'logs = [',to:'print(analyze_logs(logs))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-linux-shell-1',
   q:'线上想查看本机 8080 端口当前是哪一个服务进程在监听，最轻量高效的命令是？',
   options:['ss -lntp | grep 8080','df -hT /var/log/app','chown -R root:root .','tail -f /dev/urandom'],
   why:['','df -hT 看磁盘分区容量占用。','chown 用于改文件属主。','tail /dev/urandom 会不断读随机字节流。'],
   answer:0,
   explain:'ss 直接从内核空间读取 socket 信息，加 -lntp 即可一眼看到监听地址和绑定 PID/程序名。',
   interview:'q-ebbd68878265c297',
  },
  {
   id:'no-linux-shell-2',
   q:'滚动发布更新服务时，应该优先向旧进程发送哪种信号而不是上来就发 SIGKILL（-9）？',
   options:['SIGTERM (15) 触发优雅停机','SIGSTOP 挂起进程等待十年','SIGSEGV 伪造段错误崩掉进程','SIGTSTP 把进程放到前台暂停'],
   why:['','SIGSTOP 只是冻结暂停而非退出释放端口。','SIGSEGV 会直接产生异常核心转储中断事务。','SIGTSTP 会把任务切入挂起状态不清理资源。'],
   answer:0,
   explain:'SIGTERM 允许进程执行收尾钩子：关闭新流量接入、等存量 HTTP/RPC 请求跑完再关闭数据库连接。',
   interview:'q-4e7ba0cd44f8f0c2',
  },
  {
   id:'no-linux-shell-3',
   type:'multi',
   q:'当应用日志报错 Too many open files 时，下列排查手段哪些正确？（多选）',
   options:['ulimit -n 查看进程句柄上限','ls /proc/<pid>/fd 查具体打开项','检查 HTTP/DB 连接用完是否忘记关闭','重装网卡物理固件即可解决句柄泄漏'],
   why:['','','','句柄泄漏绝大多数是代码里没 close 连接或文件流导致的，与网卡固件无关。'],
   answers:[0,1,2],
   explain:'在 Linux 下普通文件、Socket、管道都占用 fd，没 defer Close() 是导致 fd 耗尽最常见原因。',
  },
  {
   id:'no-linux-shell-4',
   type:'judge',
   q:'把输出重定向写成 cmd > app.log 2>&1 的作用，是把标准错误（stderr）也一并合并写入 app.log 中。',
   answer:true,
   explain:'如果不加 2>&1，大量异常堆栈会只打在 stderr 而漏进普通 stdout 日志文件。',
  },
  {
   id:'no-linux-shell-5',
   type:'fill',
   q:'用 ps 命令发现大量处于 Z 状态的进程时，它们被称为 ____ 进程，因为它们自己已退出但父进程迟迟未 wait 回收。',
   accepted:['僵尸','zombie','Zombie','僵尸进程'],
   explain:'清理僵尸进程的关键在于找到并修复或重启它的父进程 PPID，直接 kill -9 僵尸自身无效。',
   interview:'q-064ae81801a23ffa',
  },
  {
   id:'no-linux-shell-6',
   q:'一条命令把某 20GB 大日志文本里最新出现的 100 行报错打印到终端并实时跟踪，写法恰当的是？',
   options:['cat big.log 一次性全吐进窗口','tail -n 100 -f big.log 追踪末尾','touch -c big.log 刷新修改时间戳','mv big.log big.bak 改名为备份'],
   why:['cat 会把 20GB 从第 1 行到末尾全部打进终端，极卡且看不到末尾。','','touch 只改时间戳不看内容。','mv 只是重命名文件。'],
   answer:1,
   explain:'tail -n 100 -f 直接 seek 到文件尾部读取最后百行并挂起监听追加内容。',
  },
  {
   id:'no-linux-shell-7',
   type:'short',
   q:'为什么生产环境下做服务发布时不能直接使用 kill -9 杀掉老进程？描述优雅停机的基本流程。',
   reference:'kill -9（SIGKILL）会被内核无条件强杀，进程连捕获的机会都没有，导致正在扣款写库的请求突然断掉、数据库连接和分布式锁来不及释放。正确做法是发送 SIGTERM (15)：1) 网关或注册中心先摘除该实例流量（就绪检查返回失败）；2) 停止接收新连接但保持老连接跑完存量请求（设兜底超时如 15s）；3) 刷空日志与刷盘缓冲并关闭连接池后干净退出。',
   points:['SIGKILL 会强行打断进行中的业务请求与锁释放','先从注册中心/网关摘流并拒绝新请求','等待在途请求完成后优雅关闭连接池再退出'],
   explain:'优雅停机（Graceful Shutdown）是零停机滚动发布的基石。',
  },
  {
   id:'no-linux-shell-8',
   type:'code',
   q:'请编写端口占用过滤器 ParseListeningPorts：输入 ss -lntp 风格的多行字符串（每行格式如 "LISTEN 0 128 0.0.0.0:8080 ... pid=42"），提取所有处于 LISTEN 状态行的端口号（整数去重升序返回）。',
   code:`// TODO: 解析监听行中的端口号列表`,
   reference:`func ParseListeningPorts(lines []string) []int {
	seen := make(map[int]bool)
	var ports []int
	for _, ln := range lines {
		fields := strings.Fields(ln)
		if len(fields) < 4 || fields[0] != "LISTEN" {
			continue
		}
		addr := fields[3]
		if idx := strings.LastIndexByte(addr, ':'); idx >= 0 {
			if p, err := strconv.Atoi(addr[idx+1:]); err == nil && !seen[p] {
				seen[p] = true
				ports = append(ports, p)
			}
		}
	}
	sort.Ints(ports)
	return ports
}`,
   references:{
    go:`func ParseListeningPorts(lines []string) []int {
	seen := make(map[int]bool)
	var ports []int
	for _, ln := range lines {
		fields := strings.Fields(ln)
		if len(fields) < 4 || fields[0] != "LISTEN" {
			continue
		}
		addr := fields[3]
		if idx := strings.LastIndexByte(addr, ':'); idx >= 0 {
			if p, err := strconv.Atoi(addr[idx+1:]); err == nil && !seen[p] {
				seen[p] = true
				ports = append(ports, p)
			}
		}
	}
	sort.Ints(ports)
	return ports
}`,
    java:`List<Integer> parseListeningPorts(List<String> lines) {
    Set<Integer> ports = new TreeSet<>();
    for (String ln : lines) {
        String[] f = ln.trim().split("\\\\s+");
        if (f.length < 4 || !"LISTEN".equals(f[0])) continue;
        int idx = f[3].lastIndexOf(':');
        if (idx >= 0) ports.add(Integer.parseInt(f[3].substring(idx + 1)));
    }
    return new ArrayList<>(ports);
}`,
    python:`def parse_listening_ports(lines: list[str]) -> list[int]:
    ports = set()
    for ln in lines:
        f = ln.split()
        if len(f) < 4 or f[0] != "LISTEN":
            continue
        if ":" in f[3]:
            ports.add(int(f[3].rsplit(":", 1)[1]))
    return sorted(ports)`,
   },
   points:['过滤 LISTEN 状态行','用 LastIndex 处理含 IPv6 冒号的 addr:port 地址','去重并升序输出端口数组'],
   explain:'注意 IPv6 地址如 [::]:8080 带有多个冒号，必须从右往左找最后一个冒号切端口。',
  },
 ],
};

export const noTcpUdp:AiLevel={
 id:'no-tcp-udp',
 title:'TCP 握手挥手、状态机与粘包拆包实战',
 summary:'三次握手队列（SYN/Accept Queue）、TIME_WAIT 成因与长度前缀帧编解码',
 lessons:[
  {
   title:'为什么建立连接要三次握手、断开连接常要四次挥手？',
   body:'三次握手核心目的是**双方都确认彼此“能发也能收”，同时同步初始序列号 ISN**：\n第一次 SYN（Client→Server）：服务端确认客户能发、自己能收；\n第二次 SYN+ACK（Server→Client）：客户端确认自己能发能收，服务端也能发能收；\n第三次 ACK（Client→Server）：服务端确认客户收到了自己的 SYN。\n（为什么不能两次？若旧延迟的 SYN 滞留网络后来才到达服务端，没有第三次 ACK 确认，服务端会傻等并白白占用资源。）\n服务端内部还有两个关键队列：\n半连接队列（SYN Queue）：存放收到 SYN 但没收完第三次 ACK 的连接；\n全连接队列（Accept Queue / somaxconn）：已完成握手等待应用 accept() 取走；若应用卡死或队列过小（如 listen backlog 太小），全连接溢出就会让客户端超时或收 RST！',
  },
  {
   title:'四次挥手与主动关闭方的 TIME_WAIT 状态',
   body:'因为 TCP 是全双工（双向独立数据流），客户端发 FIN 说“我不发数据了”，服务端回 ACK 后可能还有剩下的响应数据要继续吐给客户端，等发完了服务端才回自己的 FIN，所以合并不到一起变成四次挥手。\n谁主动发第一个 FIN，谁就在最后回完 ACK 后等 **2MSL（在 Linux 下常见约 60 秒）进入 TIME_WAIT**：\n1) 确保最后一个 ACK 万一丢包时能重传响应对端重发的 FIN；\n2) 让本次连接在网络里迷路的旧报文彻底自然消亡，防止立即复用相同四元组时串包。\n这就是为什么“高并发短连接爬虫/网关作为主动发起方会堆满数万 TIME_WAIT 端口”——解法是改用 HTTP/gRPC 长连接连接池，而不是乱改内核强行复用导致错乱！',
   code:`// TCP 面向字节流无消息边界 -> 需要应用层帧协议切包
// Packet: [ len (4 bytes) | JSON / Protobuf Body ]`,
   explain:[
    {at:'// TCP 面向字节流',text:'TCP 只管按字节顺序发送字节流，可能把两笔请求粘成一口气读到（粘包），也可能把一笔大包劈两半先后读到（拆包）。'},
    {at:'// Packet:',text:'主流 RPC / MQ 统一用“长度前缀 + 报文体”或换行分隔符，循环缓冲凑齐指定字节数再派发上层业务解析。'},
   ],
  },
  {
   title:'自己动手写：一个基于长度前缀解决粘包/拆包的帧解码器',
   body:'按你选的语言补全 FrameDecoder.Feed：TCP 网络每次 Feed 进来的字节片段可能是半截包（拆包），也可能是粘连的两三个包（粘包）。格式规定每帧为 `4 字符十进制长度头(如 "0005") + N 字节负载`，累积解析出所有完整帧，余下不完整片段留在内部 buffer 等待下次到达。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 FrameDecoder.Feed：循环读取 4 字符长度头，仅当剩余字节 >= 4 + bodyLen 时切片完整帧并保留残余尾巴。',
       '在操场运行校验既包含半包拆分又包含多包粘连的流式输入。',
      ],
      expect:'msgs -> [hello world! tcp]',
     },
     code:`package main

import (
	"fmt"
	"strconv"
)

type FrameDecoder struct {
	buf string
}

func (d *FrameDecoder) Feed(chunk string) []string {
	d.buf += chunk
	var out []string
	// TODO：循环检查 len(d.buf) >= 4：解析前 4 位为 n；若 len(d.buf) < 4+n 跳出；切出 d.buf[4:4+n] 追加 out 并截断 d.buf = d.buf[4+n:]
	_ = strconv.Atoi
	return out
}

func main() {
	d := &FrameDecoder{}
	var all []string
	// 故意切碎成拆包与粘包混合片段："0005hel" + "lo0006world!00" + "03tcp"
	for _, c := range []string{"0005hel", "lo0006world!00", "03tcp"} {
		all = append(all, d.Feed(c)...)
	}
	fmt.Println("msgs ->", all)
}`,
     explain:[
      {at:'package main',to:'var out []string',text:'把新抵达的网络片段拼接到暂存缓冲区末端，初始化返回帧列表。'},
      {at:'// TODO：',to:'return out',text:'TODO：循环切出已收齐的“长度头+负载”，不足整帧留在 buf 等下一包。'},
      {at:'func main() {',to:'fmt.Println("msgs ->", all)',text:'模拟拆包又粘包的网络字节块，测试还原是否完整无缺。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"strconv"
)

type FrameDecoder struct {
	buf string
}

func (d *FrameDecoder) Feed(chunk string) []string {
	d.buf += chunk
	var out []string
	for len(d.buf) >= 4 {
		n, err := strconv.Atoi(d.buf[:4])
		if err != nil || len(d.buf) < 4+n {
			break
		}
		out = append(out, d.buf[4:4+n])
		d.buf = d.buf[4+n:]
	}
	return out
}

func main() {
	d := &FrameDecoder{}
	var all []string
	for _, c := range []string{"0005hel", "lo0006world!00", "03tcp"} {
		all = append(all, d.Feed(c)...)
	}
	fmt.Println("msgs ->", all)
}`,
      explain:[
       {at:'package main',to:'for len(d.buf) >= 4 {',text:'每次拼接片段后尝试循环拆帧，至少收齐 4 字节头部才读长度。'},
       {at:'n, err := strconv.Atoi',to:'return out',text:'若缓冲区够 4+n 就切出一帧完整消息；否则 break 等待下一次网络推送，最终返回全部解出的帧。'},
       {at:'func main() {',to:'fmt.Println("msgs ->", all)',text:'运行验证精确还原三个完整包。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 feed 方法解决粘包和拆包还原出完整帧列表。',
       '在操场运行校验输出。',
      ],
      expect:'msgs -> [hello, world!, tcp]',
     },
     code:`import java.util.*;

public class Main {
    static String buf = "";

    static List<String> feed(String chunk) {
        buf += chunk;
        List<String> out = new ArrayList<>();
        // TODO：循环解析 4 位十进制长度头并截取完整帧
        return out;
    }

    public static void main(String[] args) {
        List<String> all = new ArrayList<>();
        for (String c : List.of("0005hel", "lo0006world!00", "03tcp")) {
            all.addAll(feed(c));
        }
        System.out.println("msgs -> " + all);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return out;',text:'TODO：循环消费凑齐完整帧，残缺部分继续留在 buf。'},
      {at:'public static void main(',to:'System.out.println("msgs -> " + all);',text:'验证还原结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static String buf = "";

    static List<String> feed(String chunk) {
        buf += chunk;
        List<String> out = new ArrayList<>();
        while (buf.length() >= 4) {
            int n = Integer.parseInt(buf.substring(0, 4));
            if (buf.length() < 4 + n) break;
            out.add(buf.substring(4, 4 + n));
            buf = buf.substring(4 + n);
        }
        return out;
    }

    public static void main(String[] args) {
        List<String> all = new ArrayList<>();
        for (String c : List.of("0005hel", "lo0006world!00", "03tcp")) {
            all.addAll(feed(c));
        }
        System.out.println("msgs -> " + all);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return out;',text:'循环凑齐 4+n 才产出消息，既抗拆包又能一次拆出多条粘连包。'},
       {at:'public static void main(',to:'System.out.println("msgs -> " + all);',text:'运行验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 FrameDecoder.feed 完成带状态字节流拆包。',
       '在操场运行校验输出。',
      ],
      expect:"msgs -> ['hello', 'world!', 'tcp']",
     },
     code:`class FrameDecoder:
    def __init__(self):
        self.buf = ""

    def feed(self, chunk: str) -> list[str]:
        self.buf += chunk
        out = []
        # TODO：循环凑齐 4 位十进制长度与负载切片
        return out

dec = FrameDecoder()
all_msgs = []
for c in ["0005hel", "lo0006world!00", "03tcp"]:
    all_msgs.extend(dec.feed(c))
print("msgs ->", all_msgs)`,
     explain:[
      {at:'class FrameDecoder:',to:'return out',text:'TODO：实现长度前缀流式解码状态机。'},
      {at:'dec = FrameDecoder()',to:'print("msgs ->", all_msgs)',text:'测试混合粘包与半包输入。'},
     ],
     solution:{
      code:`class FrameDecoder:
    def __init__(self):
        self.buf = ""

    def feed(self, chunk: str) -> list[str]:
        self.buf += chunk
        out = []
        while len(self.buf) >= 4:
            n = int(self.buf[:4])
            if len(self.buf) < 4 + n:
                break
            out.append(self.buf[4:4 + n])
            self.buf = self.buf[4 + n:]
        return out

dec = FrameDecoder()
all_msgs = []
for c in ["0005hel", "lo0006world!00", "03tcp"]:
    all_msgs.extend(dec.feed(c))
print("msgs ->", all_msgs)`,
      explain:[
       {at:'class FrameDecoder:',to:'return out',text:'不足 4 字节长度头或不足 4+n 字节正文都先等待，收齐才产出切片并前移缓冲区。'},
       {at:'dec = FrameDecoder()',to:'print("msgs ->", all_msgs)',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'no-tcp-udp-1',
   q:'高并发短连接客户端向另一台微服务疯狂发起请求后主动 close 连接，最容易在本机看到大量句柄陷入什么 TCP 状态？',
   options:['TIME_WAIT 等待 2MSL','LISTEN 等待客户端接入','SYN_RCVD 半连接等待','ESTABLISHED 无限握手'],
   why:['','LISTEN 是服务端监听端口等待接入的状态。','SYN_RCVD 是服务端收到 SYN 等第三次 ACK 时的状态。','ESTABLISHED 表示连接已建好处于通信期，并非主动关闭后。'],
   answer:0,
   explain:'主动发第一个 FIN 的一端在最后发出 ACK 后必须进入 TIME_WAIT 等待 2MSL，防最后 ACK 丢失与旧包串线；解法是复用连接池。',
   interview:'q-08fb60683f76a0f5',
  },
  {
   id:'no-tcp-udp-2',
   q:'在自定义 TCP 私有协议里经常出现所谓的“粘包与拆包”现象，最本质的物理原因在于？',
   options:['TCP 是无边界字节流协议','交换机网线插头接触松动','TCP 协议头缺少目标端口号','操作系统会自动加密并改长度'],
   why:['','网线松动导致物理层丢包重传，不是粘包拆包的定义原因。','TCP 报文头清晰携带着源目端口号。','内核 TCP 不会自动替应用层做负载加密或篡改。'],
   answer:0,
   explain:'TCP 在发送/接收缓冲区眼里只是一串连续字节流，上层连续 Write 两次可能合并成一个大段发出，一次大 Write 也可能按 MSS 拆分抵达。',
   interview:'q-9cafb41f379b66d3',
  },
  {
   id:'no-tcp-udp-3',
   type:'multi',
   q:'在设计自定义网络通信帧来解决 TCP 粘包拆包时，工程里通用的边界切分方案包括哪些？（多选）',
   options:['消息头带长度字段 Length-Prefix','规定固定的消息长度比如每帧 128B','使用特殊分隔符比如换行或 \\r\\n','假设每发一次 Write 就收一次 Read'],
   why:['','','','假设单次 send 严格对应对端单次 recv 是经典的跨网即崩错误认知。'],
   answers:[0,1,2],
   explain:'定长帧、分隔符（如 HTTP Header 的 \\r\\n\\r\\n / Redis RESP）与长度前缀（Protobuf/HTTP2/gRPC）是最稳妥的三种界定方式。',
  },
  {
   id:'no-tcp-udp-4',
   type:'judge',
   q:'UDP 面向数据报有明确的报文边界，每次 sendto 发一个整包在收端要么完整收到要么不收，不存在字节流粘包问题；但它默认不保证顺序和可靠重传。',
   answer:true,
   explain:'UDP 保留消息边界但无拥塞控制、无确认重传、可能乱序丢包（除非像 QUIC/KCP 在上层自行补齐可靠性）。',
   interview:'q-7eaa08c3883d24fd',
  },
  {
   id:'no-tcp-udp-5',
   type:'fill',
   q:'当应用进程繁忙来不及调用 accept() 领走已完成三次握手的连接，内核的 ____ 队列（Accept Queue）被塞满后会丢弃或拒绝新连接。',
   accepted:['全连接','全连接队列','Accept Queue','accept'],
   explain:'生产环境可适当调大内核 somaxconn 与应用 listen backlog，并排查服务是否被同步阻塞卡住来不及 accept。',
   interview:'q-266a817d33c39176',
  },
  {
   id:'no-tcp-udp-6',
   q:'为什么 TCP 握手只需三次确认，而优雅关闭整个连接通常需要走“四次挥手”？',
   options:['关闭全双工双方向需各自发 FIN','因为客户端网卡带宽天生比服务端小','系统调用 close 故意触发两次超时','为了绕过防火墙的端口扫描策略'],
   why:['','握手阶段不涉及对等方向残余数据未吐完的情况，关闭则有半关闭窗口。','close 不依赖两次超时。','挥手次数是由全双工可靠断开协议语义决定，与防火墙无关。'],
   answer:0,
   explain:'服务端收到对端 FIN 回完 ACK 后，自己可能还有尚未发完的响应数据，发完再发自己这边的 FIN。',
   interview:'q-5e4b02fba660c3d1',
  },
  {
   id:'no-tcp-udp-7',
   type:'short',
   q:'为什么客户端如果因为服务端未就绪收不到回复，直接用“两次握手”建立连接会有什么安全/资源漏洞？',
   reference:'假设客户端发了 SYN_1 但被网络堵住迟到；客户端超时重发 SYN_2 连上通信并完结关闭。稍后迷路的旧 SYN_1 抵达服务端，如果是两次握手，服务端回一个 ACK 就以为连接建好了，白白在内存为“并不存在的客户端连接”挂起状态和端口等待发呆（尤其放大 SYN Flood / 状态资源泄漏风险）。',
   points:['过期迟到的旧 SYN 报文可能误建幽灵连接','服务端单方分配状态白等消耗资源','三次握手由客户最终确认防止已失效报文复活'],
   explain:'第三次 ACK 把决定“本次连接真的有效”的拍板权留在了连接发起端。',
  },
  {
   id:'no-tcp-udp-8',
   type:'code',
   q:'请编写长度前缀帧编码器 EncodeFrame：接收任意字符串 payload，返回“4 位补零十进制长度前缀 + 原始正文”（例如 payload="go" -> "0002go"，空串 -> "0000"）。',
   code:`// TODO: 将正文编码为 4 位长度前缀帧`,
   reference:`func EncodeFrame(payload string) string {
	return fmt.Sprintf("%04d%s", len(payload), payload)
}`,
   references:{
    go:`func EncodeFrame(payload string) string {
	return fmt.Sprintf("%04d%s", len(payload), payload)
}`,
    java:`String encodeFrame(String payload) {
    return String.format("%04d%s", payload.length(), payload);
}`,
    python:`def encode_frame(payload: str) -> str:
    return f"{len(payload):04d}{payload}"`,
   },
   points:['按正文长度格式化定宽 4 位十进制零填充','紧跟拼接原始正文载荷','配合固定头长度实现精确拆帧'],
   explain:'真实二进制网络协议常用大端序 `binary.BigEndian.PutUint32` 用 4 字节表示最大 4GB 载荷长度，逻辑完全等价。',
  },
 ],
};
