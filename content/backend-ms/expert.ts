import type {AiLevel} from '../journey';

// 微服务、云原生与系统设计 · 专家（第 10–12 关）：Docker 与 Compose → K8s 编排探针排障 → 高并发系统设计综合实战。
export const msDocker:AiLevel={
 id:'ms-docker',
 title:'容器化实战：Dockerfile 多阶段构建与 Docker Compose 编排',
 summary:'容器隔离本质、镜像分层缓存、Go/Java/Python 多阶段 Dockerfile 与 Compose 编排',
 lessons:[
  {
   title:'容器不是虚拟机：共享内核的隔离进程',
   body:'虚拟机虚拟整套硬件并跑完整客户机内核，启动几十秒、占几百 MB 到数 GB 内存；\n容器本质是宿主机上一个受隔离的普通进程，共享宿主机 Linux 内核，因此秒级启动、损耗极低。\nLinux 内核三大隔离底座：\n一、namespaces（命名空间）：隔离视野（PID 进程号、NET 网卡端口、MNT 文件系统、UTS 主机名）；\n二、cgroups（控制组）：限制资源配额（最多用 2 核 CPU、512MB 内存，超内存直接 OOM Kill）；\n三、capabilities + seccomp：裁剪系统调用权限，即便容器内以 root 运行也无法破坏宿主机。',
  },
  {
   title:'镜像分层缓存与持久化卷（Volume）',
   body:'Dockerfile 每条 RUN/COPY 指令都会产生一层只读镜像层；只有某层文件变了，这一层及后面所有层才重新构建。\n因此要把变化最慢的“下载依赖清单”放前面，变化最快的“业务源码”放后面！\n容器启动时在顶层加一层薄薄的“可写层”，删掉容器数据就没了。数据库、日志等必须挂载宿主机或外部 Volume（数据卷）。',
  },
  {
   title:'多阶段生产级 Dockerfile（Go / Java / Python 对比）',
   body:'别把几十上百 MB 的编译器和构建缓存打包进线上镜像！多阶段构建先在第一阶段编译打包，第二阶段换极小基础镜像只拷走运行产物。按你选的语言查看最佳写法。',
   variants:{
    go:{
     body:'Go 编译出静态二进制文件，第二阶段可以直接用极小的 distroless 或 alpine 镜像，最终镜像往往不到 20MB。',
     code:`FROM golang:1.24 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /app ./cmd/server

FROM gcr.io/distroless/static-debian12
COPY --from=builder /app /app
EXPOSE 8080
ENTRYPOINT ["/app"]`,
     explain:[
      {at:'FROM golang:1.24 AS builder',to:'WORKDIR /src',text:'第一阶段用完整 Go 工具链镜像。'},
      {at:'COPY go.mod go.sum ./',to:'RUN go mod download',text:'先只拷依赖清单下载依赖，改业务代码时这一层 100% 命中缓存。'},
      {at:'COPY . .',to:'RUN CGO_ENABLED=0 go build -o /app ./cmd/server',text:'复制源代码并静态编译出无外部 libc 依赖的单文件。'},
      {at:'FROM gcr.io/distroless/static-debian12',to:'ENTRYPOINT ["/app"]',text:'第二阶段换极小 distroless 运行时，只拷走二进制产物，无 shell 攻击面极小。'},
     ],
    },
    java:{
     body:'Java 第一阶段用 Maven/JDK 打包出 fat jar，第二阶段只用 JRE（eclipse-temurin:21-jre-alpine）运行，省去 JDK 编译器和源码体积。',
     code:`FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /src
COPY pom.xml .
RUN mvn dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /src/target/app.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]`,
     explain:[
      {at:'FROM maven:3.9-eclipse-temurin-21 AS builder',to:'RUN mvn dependency:go-offline',text:'第一阶段先只拷 pom.xml 缓存 Maven 依赖，避免每次改业务代码重下 jar 包。'},
      {at:'COPY src ./src',to:'RUN mvn -q package -DskipTests',text:'复制业务源码打成可执行 jar。'},
      {at:'FROM eclipse-temurin:21-jre-alpine',to:'ENTRYPOINT ["java", "-jar", "app.jar"]',text:'第二阶段只保留轻量化 JRE 环境并运行 jar。'},
     ],
    },
    python:{
     body:'Python 没有单文件二进制，但仍可用两阶段构建：第一阶段安装编译轮子到虚拟环境 /venv（可能含 gcc），第二阶段只把 /venv 和代码拷进 python:3.12-slim。',
     code:`FROM python:3.12 AS builder
WORKDIR /src
RUN python -m venv /venv
COPY requirements.txt .
RUN /venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.12-slim
WORKDIR /app
COPY --from=builder /venv /venv
COPY . .
ENV PATH="/venv/bin:$PATH"
EXPOSE 8080
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]`,
     explain:[
      {at:'FROM python:3.12 AS builder',to:'RUN /venv/bin/pip install --no-cache-dir -r requirements.txt',text:'第一阶段创建独立虚拟环境并安装所有依赖包。'},
      {at:'FROM python:3.12-slim',to:'ENV PATH="/venv/bin:$PATH"',text:'第二阶段换用轻量的 slim 镜像，直接拷走现成的 /venv 和代码并加入 PATH。'},
      {at:'EXPOSE 8080',to:'CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]',text:'暴露端口并监听 0.0.0.0，否则宿主机映射端口无法访问容器内部服务。'},
     ],
    },
   },
  },
  {
   title:'动手试试：用 Docker Compose 一键编排 MySQL + Redis',
   body:'本地开发微服务不需要挨个记复杂的 docker run 参数。一份 docker-compose.yml 就能同时拉起 MySQL 8.4 和 Redis 7 并自动放到同一个内网 DNS 里（容器之间直接用服务名 mysql、redis 互相连接！）。',
   practice:{
    steps:[
     '新建目录 be-lab，保存下方内容为 docker-compose.yml。',
     '在终端执行 docker compose up -d 一键启动整套中间件环境。',
     '执行 docker compose ps 确认状态正常，练完用 docker compose down 清理。',
    ],
    expect:'be-lab-mysql   Up\nbe-lab-redis   Up',
   },
   code:`services:
  mysql:
    image: mysql:8.4
    container_name: be-lab-mysql
    environment:
      MYSQL_ROOT_PASSWORD: lab_password
      MYSQL_DATABASE: shop
    ports:
      - "3306:3306"
    command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci

  redis:
    image: redis:7-alpine
    container_name: be-lab-redis
    ports:
      - "6379:6379"`,
   explain:[
    {at:'services:',to:'mysql:',text:'声明要编排的服务列表，首先是 mysql。'},
    {at:'image: mysql:8.4',to:'command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci',text:'指定镜像、密码、默认库、端口与 utf8mb4 字符集。'},
    {at:'redis:',to:'- "6379:6379"',text:'编排同网络下的 Redis 7 服务，其他容器可通过主机名 redis:6379 直连。'},
   ],
  },
 ],
 quiz:[
  {
   id:'ms-docker-1',
   q:'容器和虚拟机相比，最本质的底层架构差异在于？',
   options:['容器与宿主机共享操作系统内核','容器的镜像体积比虚拟机大很多','容器必须在公有云里才能跑起来','虚拟机无法在内部运行 Linux 程序'],
   why:['','容器没有完整客户机操作系统，体积和内存占用比虚拟机小一个数量级。','容器在本机笔记本同样秒级运行。','虚拟机当然可以运行各种操作系统。'],
   answer:0,
   explain:'虚拟机有独立的 Guest OS 内核，容器只是宿主机内核用 namespaces 和 cgroups 隔离出的进程。',
   interview:'q-3679d212a21d6fd0',
  },
  {
   id:'ms-docker-2',
   q:'写 Dockerfile 时，把 COPY go.mod 和 RUN go mod download 写在 COPY . . 之前的主要目的是？',
   options:['让编译出来的二进制运行更快','利用镜像层缓存加速后续增量构建','防止容器在运行期访问外网接口','让镜像可以自动跳过探针健康检查'],
   why:['运行时速度和构建时的层顺序无关。','','构建阶段层顺序不改变运行时网络策略。','镜像层缓存和 K8s 探针检查没有关系。'],
   answer:1,
   explain:'改业务代码不会改变依赖清单文件，因此耗时的下载依赖层可以 100% 命中缓存直接复用。',
  },
  {
   id:'ms-docker-3',
   type:'multi',
   q:'Linux 内核支撑容器隔离与安全限制的机制包括哪些？（多选）',
   options:['namespaces 隔离进程与网络视野','cgroups 限制 CPU 与内存上限','seccomp 与 capabilities 裁剪权限','Docker 统一重写所有应用机器码'],
   why:['','','','Docker 不会修改你的应用程序机器码，容器内跑的就是原生编译产物。'],
   answers:[0,1,2],
   explain:'namespaces 管“能看到什么”，cgroups 管“能用多少资源”，seccomp/capabilities 收紧特权安全边界。',
  },
  {
   id:'ms-docker-4',
   type:'judge',
   q:'容器里服务启动后监听在 127.0.0.1:8080，在宿主机通过 -p 8080:8080 端口映射依然可以正常访问到它。',
   answer:false,
   explain:'容器有独立的网络命名空间，127.0.0.1 只对容器内部回环可见，容器内服务必须监听 0.0.0.0:8080 才能通过端口映射和 Service 访问。',
  },
  {
   id:'ms-docker-5',
   type:'fill',
   q:'容器删除时它的顶层可写层会随之销毁，数据库等持久化文件必须挂载到独立生命周期的 ____（数据卷）中。',
   accepted:['Volume','volume','卷'],
   explain:'Docker Volume 或绑定宿主机目录能独立于容器生命周期保存数据。',
   interview:'q-338e4cf75022dc37',
  },
  {
   id:'ms-docker-6',
   q:'同一份 docker-compose.yml 里定义了 app 和 mysql 两个服务，app 容器内部连接 MySQL 应该填写的主机地址是？',
   options:['localhost:3306','mysql:3306','127.0.0.1:3306','host-only:0'],
   why:['在 app 容器内部，localhost 指的是 app 自己，里面并没有运行 MySQL。','','127.0.0.1 同理指向 app 自身环回地址。','不是有效的 Compose 服务名地址。'],
   answer:1,
   explain:'Docker Compose 自动创建共享桥接网络并提供内网 DNS，直接使用服务名 mysql 作为主机名即可解析连通。',
  },
  {
   id:'ms-docker-7',
   type:'judge',
   q:'在多阶段构建 Dockerfile 中，最终运行镜像里包含完整的 gcc 编译器和全部项目源代码有助于线上安全排查。',
   answer:false,
   explain:'线上运行镜像带着编译器、shell 和源码不仅体积臃肿，还会给入侵者提供极大便利；应当用 distroless 或精简基础镜像只拷贝运行时产物。',
  },
  {
   id:'ms-docker-8',
   type:'code',
   q:'请编写一个检查容器构建前层序和配置规范的校验函数 validateContainerConfig(listenAddr, steps)：1) 确认服务监听地址不能绑定 127.0.0.1/localhost（须 0.0.0.0 或 :port）；2) 确认依赖下载步骤（"deps"）排在源码拷贝（"copy_src"）之前以命中缓存。两项都满足返回 true。',
   code:`// TODO: 实现容器监听地址与 Dockerfile 构建顺序规范检查`,
   reference:`func validateContainerConfig(listenAddr string, steps []string) bool {
	if strings.HasPrefix(listenAddr, "127.0.0.1") || strings.HasPrefix(listenAddr, "localhost") {
		return false
	}
	depsIdx, srcIdx := -1, -1
	for i, s := range steps {
		if s == "deps" && depsIdx == -1 {
			depsIdx = i
		}
		if s == "copy_src" && srcIdx == -1 {
			srcIdx = i
		}
	}
	return depsIdx >= 0 && srcIdx > depsIdx
}`,
   references:{
    go:`func validateContainerConfig(listenAddr string, steps []string) bool {
	if strings.HasPrefix(listenAddr, "127.0.0.1") || strings.HasPrefix(listenAddr, "localhost") {
		return false
	}
	depsIdx, srcIdx := -1, -1
	for i, s := range steps {
		if s == "deps" && depsIdx == -1 {
			depsIdx = i
		}
		if s == "copy_src" && srcIdx == -1 {
			srcIdx = i
		}
	}
	return depsIdx >= 0 && srcIdx > depsIdx
}`,
    java:`boolean validateContainerConfig(String listenAddr, List<String> steps) {
    if (listenAddr.startsWith("127.0.0.1") || listenAddr.startsWith("localhost")) {
        return false;
    }
    int depsIdx = steps.indexOf("deps");
    int srcIdx = steps.indexOf("copy_src");
    return depsIdx >= 0 && srcIdx > depsIdx;
}`,
    python:`def validate_container_config(listen_addr: str, steps: list[str]) -> bool:
    if listen_addr.startswith("127.0.0.1") or listen_addr.startswith("localhost"):
        return False
    if "deps" not in steps or "copy_src" not in steps:
        return False
    return steps.index("deps") < steps.index("copy_src")`,
   },
   points:[
    '校验监听地址不能是 127.0.0.1 或 localhost',
    '找出 deps 和 copy_src 在构建步骤中的位置',
    '确保 deps 存在且严格排在 copy_src 之前',
   ],
   explain:'监听 0.0.0.0 确保外部映射可达，依赖先行确保构建层缓存命中率。',
  },
 ],
};

export const msK8s:AiLevel={
 id:'ms-k8s',
 title:'Kubernetes 编排、探针、灰度发布与故障排查',
 summary:'声明式调谐循环、三种健康探针、扩展-收缩灰度迁表与 CrashLoopBackOff 排障',
 lessons:[
  {
   title:'K8s 核心思想：声明期望状态 + 控制器调谐（Reconcile）',
   body:'K8s 不下发“在某台机器启一个进程”这种命令，而是让你提交一份 YAML 描述期望状态（如 replicas: 3）。\n控制面（API Server、etcd、Scheduler、Controller Manager）与节点代理（kubelet、kube-proxy）不断运行“调谐循环”：\n对比“期望副本数”与“当前健康运行的 Pod 数”，少了就自动在健康节点补一个（自愈），多了就优雅回收，改镜像版本就分批滚动替换。',
  },
  {
   title:'三种健康探针千万别写混',
   body:'kubelet 靠三种探针管理容器生命周期：\n一、startupProbe：判断慢启动程序是否初始化完，未通过前不触发其他探针；\n二、livenessProbe（存活探针）：判定进程是否“死锁卡死”，失败会直接重启容器！红线：绝不要在 livenessProbe 里连数据库或 Redis，否则数据库一抖动 K8s 会把你的微服务集群全员反复重启，雪上加霜；\n三、readinessProbe（就绪探针）：判定现在能不能接流量，失败不会重启，只把 Pod 从 Service 负载均衡列表里临时摘除，恢复或优雅下线时极有用。',
   code:`livenessProbe:
  httpGet: { path: /healthz, port: 8080 }
  periodSeconds: 10
readinessProbe:
  httpGet: { path: /ready, port: 8080 }
  periodSeconds: 5`,
   explain:[
    {at:'livenessProbe:',to:'periodSeconds: 10',text:'存活探针每 10 秒访问 /healthz，仅检查进程本身响应不连外部 DB。'},
    {at:'readinessProbe:',to:'periodSeconds: 5',text:'就绪探针每 5 秒检查 /ready，在优雅下线或依赖不可用时让 Service 摘走流量而不重启进程。'},
   ],
  },
  {
   title:'灰度发布与数据库兼容性：“扩展-收缩”两步法',
   body:'新版本切 5% 灰度流量时，新旧两版代码同时在线且连着同一个库。此时千万不能直接 RENAME 列或 DROP 列，否则旧版本立刻 SQL 报错！\n标准“扩展-收缩”演进：\n一、扩展：先发脚本加新字段，代码先兼容同时写新旧两列、读优先新列；\n二、全量稳定：全部旧版 Pod 下线后，再发一次迁移删掉旧字段。',
  },
  {
   title:'Pod 一直 CrashLoopBackOff 怎么 3 步排查',
   body:'出现 CrashLoopBackOff 说明容器启动不久就崩溃退出：\n一、kubectl describe pod <name>：看最后状态 Exit Code（137 常是内存超 limits 被 OOMKilled；1 是程序配置错退出）和 Events；\n二、kubectl logs <name> --previous：一定要加 --previous 看“上一次崩溃前”留下的报错日志；\n三、如果是刚发版导致的，先 kubectl rollout undo deployment/web 回滚止血，再慢慢修 Bug。',
  },
  {
   title:'自己动手写：K8s 控制器调谐循环 + /ready 排空开关',
   body:'按你选的语言补全下方两段核心代码：1) Reconcile 调谐函数让运行实例数量永远逼近 desired；2) Readiness 接口根据 draining 标志决定返回 200 还是 503。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 reconcile：根据 desired 与当前 pods 切片长度差补足新 Pod 或截断多余 Pod，并补全 readyStatus。',
       '在操场运行校验输出。',
      ],
      expect:'reconciled to 3: [p1 p2 p4]\nready=200 -> draining ready=503',
     },
     code:`package main

import "fmt"

func reconcile(pods []string, desired int, nextID *int) []string {
	// TODO 1：当 len(pods) < desired 时不断追加 fmt.Sprintf("p%d", *nextID) 并自增 *nextID；大于时截断到 desired
	return pods
}

func readyStatus(draining bool) int {
	// TODO 2：draining 为 true 返回 503，否则返回 200
	return 0
}

func main() {
	nextID := 4
	pods := reconcile([]string{"p1", "p2"}, 3, &nextID)
	fmt.Println("reconciled to 3:", pods)
	pods = reconcile(pods, 1, &nextID)
	fmt.Println("scaled down to 1:", pods)
	fmt.Printf("ready=%d -> draining ready=%d\\n", readyStatus(false), readyStatus(true))
}`,
     explain:[
      {at:'package main',to:'import "fmt"',text:'导入输出包。'},
      {at:'func reconcile(',to:'return 0',text:'TODO：实现副本数量调谐逻辑及就绪探针状态码切换。'},
      {at:'func main() {',to:'readyStatus(true))',text:'运行验证扩容补齐、缩容裁剪以及就绪开关状态。'},
     ],
     solution:{
      code:`package main

import "fmt"

func reconcile(pods []string, desired int, nextID *int) []string {
	for len(pods) < desired {
		pods = append(pods, fmt.Sprintf("p%d", *nextID))
		*nextID++
	}
	if len(pods) > desired {
		pods = pods[:desired]
	}
	return pods
}

func readyStatus(draining bool) int {
	if draining {
		return 503
	}
	return 200
}

func main() {
	nextID := 4
	pods := reconcile([]string{"p1", "p2"}, 3, &nextID)
	fmt.Println("reconciled to 3:", pods)
	pods = reconcile(pods, 1, &nextID)
	fmt.Println("scaled down to 1:", pods)
	fmt.Printf("ready=%d -> draining ready=%d\\n", readyStatus(false), readyStatus(true))
}`,
      explain:[
       {at:'package main',to:'import "fmt"',text:'导入标准输出包。'},
       {at:'func reconcile(',to:'return pods',text:'声明式调谐：实际少于期望则补全，多于期望则截断缩容。'},
       {at:'func readyStatus(draining bool) int {',to:'return 200',text:'准备下线进入 draining 时返回 503，让 K8s Service 立刻停止往该 Pod 分发流量。'},
       {at:'func main() {',to:'readyStatus(true))',text:'验证缩扩容调谐及探针状态。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 reconcile 和 readyStatus 方法。',
       '在操场运行校验输出。',
      ],
      expect:'reconciled to 3: [p1, p2, p4]\nscaled down to 1: [p1]\nready=200 -> draining ready=503',
     },
     code:`import java.util.*;

public class Main {
    static List<String> reconcile(List<String> pods, int desired, int[] nextId) {
        // TODO 1：少于 desired 追加 "p" + nextId[0]++；多于则移除末尾直到等于 desired
        return pods;
    }

    static int readyStatus(boolean draining) {
        // TODO 2：draining 为 true 返回 503，否则 200
        return 0;
    }

    public static void main(String[] args) {
        int[] nextId = {4};
        List<String> pods = new ArrayList<>(List.of("p1", "p2"));
        reconcile(pods, 3, nextId);
        System.out.println("reconciled to 3: " + pods);
        reconcile(pods, 1, nextId);
        System.out.println("scaled down to 1: " + pods);
        System.out.println("ready=" + readyStatus(false) + " -> draining ready=" + readyStatus(true));
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static List<String> reconcile(',text:'定义副本调谐方法签名。'},
      {at:'// TODO 1：少于 desired',to:'return 0;',text:'TODO：实现扩缩容调谐和 /ready 开关状态。'},
      {at:'public static void main(String[] args) {',to:'readyStatus(true));',text:'运行检验调谐结果与探针返回值。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static List<String> reconcile(List<String> pods, int desired, int[] nextId) {
        while (pods.size() < desired) {
            pods.add("p" + nextId[0]++);
        }
        while (pods.size() > desired) {
            pods.remove(pods.size() - 1);
        }
        return pods;
    }

    static int readyStatus(boolean draining) {
        return draining ? 503 : 200;
    }

    public static void main(String[] args) {
        int[] nextId = {4};
        List<String> pods = new ArrayList<>(List.of("p1", "p2"));
        reconcile(pods, 3, nextId);
        System.out.println("reconciled to 3: " + pods);
        reconcile(pods, 1, nextId);
        System.out.println("scaled down to 1: " + pods);
        System.out.println("ready=" + readyStatus(false) + " -> draining ready=" + readyStatus(true));
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return pods;',text:'向期望副本数收敛，缺少补建、多余缩容。'},
       {at:'static int readyStatus(boolean draining) {',to:'return draining ? 503 : 200;',text:'排空期返回 503 配合 K8s readinessProbe 优雅摘除流量。'},
       {at:'public static void main(String[] args) {',to:'readyStatus(true));',text:'打印调谐和探针输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 reconcile 与 ready_status。',
       '在操场运行校验输出。',
      ],
      expect:'reconciled to 3: [\'p1\', \'p2\', \'p4\']\nscaled down to 1: [\'p1\']\nready=200 -> draining ready=503',
     },
     code:`def reconcile(pods: list, desired: int, next_id: list):
    # TODO 1：pods 少于 desired 时追加 f"p{next_id[0]}" 并自增 next_id[0]；多于则 pop 缩容
    return pods

def ready_status(draining: bool) -> int:
    # TODO 2：draining 为 True 返回 503，否则 200
    return 0

nid = [4]
pods = reconcile(["p1", "p2"], 3, nid)
print("reconciled to 3:", pods)
pods = reconcile(pods, 1, nid)
print("scaled down to 1:", pods)
print(f"ready={ready_status(False)} -> draining ready={ready_status(True)}")`,
     explain:[
      {at:'def reconcile(',to:'return 0',text:'TODO：实现调谐收敛循环与 /ready 状态控制。'},
      {at:'nid = [4]',to:'ready_status(True)}")',text:'测试自愈扩容、缩容及探针返回码。'},
     ],
     solution:{
      code:`def reconcile(pods: list, desired: int, next_id: list):
    while len(pods) < desired:
        pods.append(f"p{next_id[0]}")
        next_id[0] += 1
    while len(pods) > desired:
        pods.pop()
    return pods

def ready_status(draining: bool) -> int:
    return 503 if draining else 200

nid = [4]
pods = reconcile(["p1", "p2"], 3, nid)
print("reconciled to 3:", pods)
pods = reconcile(pods, 1, nid)
print("scaled down to 1:", pods)
print(f"ready={ready_status(False)} -> draining ready={ready_status(True)}")`,
      explain:[
       {at:'def reconcile(',to:'return pods',text:'对照期望副本数完成 Pod 列表的补齐与裁剪。'},
       {at:'def ready_status(draining: bool) -> int:',to:'return 503 if draining else 200',text:'处于下线摘除期返回 503。'},
       {at:'nid = [4]',to:'ready_status(True)}")',text:'运行验证输出结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-k8s-1',
   q:'把检查外部 MySQL 是否连通的 SQL 查询写进 K8s livenessProbe（存活探针）里，在数据库短暂抖动 10 秒时会造成什么事故？',
   options:['数据库会自动增加从库分担压力','所有微服务 Pod 会被反复重启','Service 域名会自动切换到新集群','容器内的本地内存会自动扩容翻倍'],
   why:['K8s 存活探针失败不会调整数据库拓扑。','','Service 不会跨集群迁移域名。','内存限制不会因为探针失败自动扩容。'],
   answer:1,
   explain:'livenessProbe 失败会触发 kubelet 重启容器；重启进程根本修不好外部数据库抖动，反而让刚恢复时全员处于重启冷启动状态。',
   interview:'q-4682e872ed62f6cb',
  },
  {
   id:'ms-k8s-2',
   q:'希望程序冷启动预热缓存需要 40 秒，期间不接入任何用户流量且不要被当作卡死重启，最应配置哪组探针？',
   options:['只配置 livenessProbe 周期 5 秒','startupProbe 配合 readinessProbe','彻底关闭全部探针并手工巡检','把 limits.memory 调到 1MB'],
   why:['启动要 40 秒，若只配 5 秒一次的 livenessProbe 还没启动完就会被直接杀掉重启。','','无探针会导致流量打进还没准备好的容器报错。','调小内存只会立刻触发 OOMKilled。'],
   answer:1,
   explain:'startupProbe 保护慢启动不被存活探针误杀；readinessProbe 确保预热完成后 Service 才把流量切进来。',
  },
  {
   id:'ms-k8s-3',
   type:'multi',
   q:'Pod 状态持续显示 CrashLoopBackOff 时，排查和止血的规范步骤包括哪些？（多选）',
   options:['kubectl describe pod 看退出码与事件','kubectl logs --previous 查上次报错日志','刚发版故障时先 rollout undo 回滚','直接删除整个 namespace 里的全部资源'],
   why:['','','','删整个 namespace 会把同命名空间所有无辜业务和配置全清掉，极其危险。'],
   answers:[0,1,2],
   explain:'先看 describe 事件与退出码（是否 137 OOM），再看 --previous 上次容器日志，发版引起的优先回滚止血。',
   interview:'q-fc7ea79fe2b6761b',
  },
  {
   id:'ms-k8s-4',
   type:'judge',
   q:'Pod 重建时 IP 地址会变化，而 Kubernetes Service 提供稳定的集群虚拟 IP 和 DNS 名称，并只把流量转发给 readinessProbe 通过的 Pod。',
   answer:true,
   explain:'Service 通过标签选择器动态维护 Endpoint 列表，实现服务发现与不健康实例摘除。',
  },
  {
   id:'ms-k8s-5',
   type:'fill',
   q:'执行 kubectl describe pod 时如果看到 Last State 的 Reason 是 ____Killed（Exit Code 137），说明容器内存超出 limits.memory 被内核强杀。',
   accepted:['OOM','oom'],
   explain:'OOMKilled 表示容器内存超限，需排查内存泄漏或合理调大 limits.memory。',
  },
  {
   id:'ms-k8s-6',
   q:'在灰度发布期间，新旧两个版本 Pod 同时运行且连着同一个数据库，需要把旧字段 old_col 改名为 new_col，最安全的做法是？',
   options:['直接 ALTER TABLE 重命名后再发新代码','扩展-收缩法先加新列并双写后删旧列','先把旧版本全部停机两小时再改表','在业务代码里屏蔽所有数据库报错'],
   why:['直接重命名会让在线运行的旧版本 Pod 立刻 SQL 报错。','','核心业务通常不允许长时间停服。','屏蔽报错会导致数据丢失而非解决兼容性。'],
   answer:1,
   explain:'“扩展-收缩”迁移：先新增列并双写兼容旧版，待全部流量切到新版且旧版下线后，再清理旧列。',
  },
  {
   id:'ms-k8s-7',
   type:'judge',
   q:'在 K8s 中执行 kubectl apply -f deploy.yaml 后，API Server 会直接逐台登录工作节点去启动容器，无需经过 etcd 和 kubelet。',
   answer:false,
   explain:'API Server 把声明写入 etcd，各控制器、Scheduler 和节点上的 kubelet 通过 Watch API Server 异步协作完成调度与启动。',
  },
  {
   id:'ms-k8s-8',
   type:'code',
   q:'请编写探测 Pod 退出排查建议函数 diagnoseExit(exitCode, reason)：当 reason == "OOMKilled" 或 exitCode == 137 时返回 "increase memory limit or check leak"；当 exitCode == 1 时返回 "check --previous logs for app panic/config"；其他非 0 返回 "inspect pod events"。',
   code:`// TODO: 实现 K8s Pod 异常退出诊断建议函数`,
   reference:`func diagnoseExit(exitCode int, reason string) string {
	if exitCode == 0 {
		return "healthy"
	}
	if reason == "OOMKilled" || exitCode == 137 {
		return "increase memory limit or check leak"
	}
	if exitCode == 1 {
		return "check --previous logs for app panic/config"
	}
	return "inspect pod events"
}`,
   references:{
    go:`func diagnoseExit(exitCode int, reason string) string {
	if exitCode == 0 {
		return "healthy"
	}
	if reason == "OOMKilled" || exitCode == 137 {
		return "increase memory limit or check leak"
	}
	if exitCode == 1 {
		return "check --previous logs for app panic/config"
	}
	return "inspect pod events"
}`,
    java:`String diagnoseExit(int exitCode, String reason) {
    if (exitCode == 0) return "healthy";
    if ("OOMKilled".equals(reason) || exitCode == 137) {
        return "increase memory limit or check leak";
    }
    if (exitCode == 1) {
        return "check --previous logs for app panic/config";
    }
    return "inspect pod events";
}`,
    python:`def diagnose_exit(exit_code: int, reason: str) -> str:
    if exit_code == 0:
        return "healthy"
    if reason == "OOMKilled" or exit_code == 137:
        return "increase memory limit or check leak"
    if exit_code == 1:
        return "check --previous logs for app panic/config"
    return "inspect pod events"`,
   },
   points:[
    'exitCode == 0 返回 healthy',
    '识别 OOMKilled / 137 提示排查内存泄漏或调整限额',
    '识别 exitCode == 1 提示查看 --previous 日志，其余返回 inspect pod events',
   ],
   explain:'按退出码和终止原因快速定向排查，是 K8s 排障基本功。',
  },
 ],
};

export const msSysdesign:AiLevel={
 id:'ms-sysdesign',
 title:'高并发系统设计综合实战：秒杀、短链与延迟关单',
 summary:'四步答题法与容量估算、秒杀漏斗防超卖、62 进制短链、CAS 延迟关单与分片计数',
 lessons:[
  {
   title:'系统设计四步法与容量估算：先算量级再画图',
   body:'面试遇到“设计一个秒杀系统/短链系统”，切忌一上来堆最复杂的微服务和 Kafka！按四步走：\n一、澄清需求与边界：要核心功能（发号+跳转 / 下单+防超卖），QPS 峰值和存储留几年；\n二、容量估算（心里有底）：日活 1000 万 × 每人 10 次读 = 1 亿次/天，平均 QPS ≈ 1 亿 / 86400 ≈ 1150，峰值按 5–10 倍算约 1 万 QPS；\n三、核心架构与数据模型：画主链路（网关 → 缓存 → 异步队列 → 存储）；\n四、聊高可用瓶颈与兜底：热点 Key、超卖、主从延迟、降级限流。',
  },
  {
   title:'秒杀系统与延迟关单核心要点',
   body:'一、秒杀是典型“读多写极少但写极端集中”的漏斗过滤：静态页面进 CDN → 网关按用户/IP 限流 → Redis Lua 脚本预扣库存（校验每人限购 1 件 + DECR 库存 >= 0）→ 抢到名额的请求进 MQ 异步写数据库生成订单，绝不让 100 万流量直接穿进 MySQL；\n二、订单 30 分钟超时自动取消：用延迟消息（RocketMQ 延迟级别或 Redis ZSet 到期扫描），**关键坑点**：消费者取消订单时必须做 CAS 状态守卫 UPDATE orders SET status=\'CANCELLED\' WHERE id=? AND status=\'UNPAID\'，防止用户恰好在第 29 分 59 秒完成支付却被延迟任务覆盖取消！',
  },
  {
   title:'短链接与微博亿级热点计数',
   body:'一、短链生成：用发号器（雪花/号段）拿全局递增唯一整数 ID，转成 62 进制（0-9a-zA-Z）约 6–7 位字符（62^6 ≈ 568 亿足够用），零哈希冲突；跳转返回 HTTP 302 临时重定向（若用 301 浏览器永久缓存后就统计不到点击量了）；\n二、热门微博每分钟几百万次点赞：单条 Redis Key 会打爆单分片 CPU。解法是做计数分片（like:post_99:0 到 :15 共 16 个分片 Key，写入随机挑一个 INCR）+ 本地内存短暂攒批合并刷新。',
  },
  {
   title:'自己动手写：Base62 短码编解码 + CAS 延迟关单状态机',
   body:'按你选的语言补全两个真实系统设计核心组件：1) 把发号器整数 ID 编码成 Base62 短码字符串；2) 带 CAS 状态守卫的超时关单函数（仅 UNPAID 状态允许转为 CANCELLED，已支付 PAID 则安全忽略）。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 EncodeBase62 与 CancelIfUnpaid。',
       '在操场运行校验短链编码结果与超时关单并发安全表现。',
      ],
      expect:'id 1000000 -> 4c92\norder 1 (UNPAID) -> CANCELLED (changed=true)\norder 2 (PAID) -> PAID (changed=false)',
     },
     code:`package main

import "fmt"

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

func EncodeBase62(n int64) string {
	if n == 0 {
		return "0"
	}
	// TODO 1：循环取余 n % 62 拼出 Base62 字符串（注意逆序）
	return ""
}

func CancelIfUnpaid(orders map[int]string, id int) bool {
	// TODO 2：仅当 orders[id] == "UNPAID" 时才改为 "CANCELLED" 并返回 true，否则不修改返回 false
	return false
}

func main() {
	fmt.Println("1000000 ->", EncodeBase62(1000000))
	orders := map[int]string{1: "UNPAID", 2: "PAID"}
	c1 := CancelIfUnpaid(orders, 1)
	c2 := CancelIfUnpaid(orders, 2)
	fmt.Println("order 1:", orders[1], "changed=", c1)
	fmt.Println("order 2:", orders[2], "changed=", c2)
}`,
     explain:[
      {at:'package main',to:'const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"',text:'定义 62 个字符组成的进制字符表。'},
      {at:'func EncodeBase62(',to:'return false',text:'TODO：实现 Base62 短码生成以及带 CAS 前置状态校验的关单方法。'},
      {at:'func main() {',to:'fmt.Println("order 2:", orders[2], "changed=", c2)',text:'运行验证短码输出及未支付/已支付两种订单的状态守卫结果。'},
     ],
     solution:{
      code:`package main

import "fmt"

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

func EncodeBase62(n int64) string {
	if n == 0 {
		return "0"
	}
	var buf []byte
	for n > 0 {
		buf = append(buf, alphabet[n%62])
		n /= 62
	}
	for i, j := 0, len(buf)-1; i < j; i, j = i+1, j-1 {
		buf[i], buf[j] = buf[j], buf[i]
	}
	return string(buf)
}

func CancelIfUnpaid(orders map[int]string, id int) bool {
	if orders[id] == "UNPAID" {
		orders[id] = "CANCELLED"
		return true
	}
	return false
}

func main() {
	fmt.Println("1000000 ->", EncodeBase62(1000000))
	orders := map[int]string{1: "UNPAID", 2: "PAID"}
	c1 := CancelIfUnpaid(orders, 1)
	c2 := CancelIfUnpaid(orders, 2)
	fmt.Println("order 1:", orders[1], "changed=", c1)
	fmt.Println("order 2:", orders[2], "changed=", c2)
}`,
      explain:[
       {at:'package main',to:'const alphabet =',text:'定义 62 进制字符表。'},
       {at:'func EncodeBase62(',to:'return string(buf)',text:'不断对 62 取余映射到字符表并反转字节序得到短码。'},
       {at:'func CancelIfUnpaid(',to:'return false',text:'模拟数据库 WHERE status=\'UNPAID\' CAS 守卫，防止覆盖已支付订单。'},
       {at:'func main() {',to:'fmt.Println("order 2:", orders[2], "changed=", c2)',text:'验证 short code 与 CAS 关单输出。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 encodeBase62 与 cancelIfUnpaid 两个核心工具方法。',
       '在操场运行校验输出。',
      ],
      expect:'1000000 -> 4c92\norder 1: CANCELLED changed=true\norder 2: PAID changed=false',
     },
     code:`import java.util.*;

public class Main {
    static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

    static String encodeBase62(long n) {
        if (n == 0) return "0";
        // TODO 1：循环 n % 62 取字母拼接并反转返回
        return "";
    }

    static boolean cancelIfUnpaid(Map<Integer, String> orders, int id) {
        // TODO 2：仅当状态为 "UNPAID" 时更新为 "CANCELLED" 返回 true
        return false;
    }

    public static void main(String[] args) {
        System.out.println("1000000 -> " + encodeBase62(1000000));
        Map<Integer, String> orders = new HashMap<>(Map.of(1, "UNPAID", 2, "PAID"));
        boolean c1 = cancelIfUnpaid(orders, 1);
        boolean c2 = cancelIfUnpaid(orders, 2);
        System.out.println("order 1: " + orders.get(1) + " changed=" + c1);
        System.out.println("order 2: " + orders.get(2) + " changed=" + c2);
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'static final String ALPHABET =',text:'定义 62 进制字母表。'},
      {at:'static String encodeBase62(long n) {',to:'return false;',text:'TODO：实现 Base62 短码与 CAS 状态守卫。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("order 2: " + orders.get(2) + " changed=" + c2);',text:'运行验证结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

    static String encodeBase62(long n) {
        if (n == 0) return "0";
        StringBuilder sb = new StringBuilder();
        while (n > 0) {
            sb.append(ALPHABET.charAt((int) (n % 62)));
            n /= 62;
        }
        return sb.reverse().toString();
    }

    static boolean cancelIfUnpaid(Map<Integer, String> orders, int id) {
        if ("UNPAID".equals(orders.get(id))) {
            orders.put(id, "CANCELLED");
            return true;
        }
        return false;
    }

    public static void main(String[] args) {
        System.out.println("1000000 -> " + encodeBase62(1000000));
        Map<Integer, String> orders = new HashMap<>(Map.of(1, "UNPAID", 2, "PAID"));
        boolean c1 = cancelIfUnpaid(orders, 1);
        boolean c2 = cancelIfUnpaid(orders, 2);
        System.out.println("order 1: " + orders.get(1) + " changed=" + c1);
        System.out.println("order 2: " + orders.get(2) + " changed=" + c2);
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'static final String ALPHABET =',text:'定义字符表。'},
       {at:'static String encodeBase62(long n) {',to:'return sb.reverse().toString();',text:'通过不停除 62 取余拼接出短链码并反转高位在前。'},
       {at:'static boolean cancelIfUnpaid(',to:'return false;',text:'仅在状态为 UNPAID 时才执行取消，避免与用户刚付款并发冲突。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("order 2: " + orders.get(2) + " changed=" + c2);',text:'运行输出验证。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 encode_base62 与 cancel_if_unpaid 两个函数。',
       '在操场运行校验输出。',
      ],
      expect:'1000000 -> 4c92\norder 1: CANCELLED changed= True\norder 2: PAID changed= False',
     },
     code:`ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode_base62(n: int) -> str:
    if n == 0:
        return "0"
    # TODO 1：循环 n % 62 构造 62 进制短码
    return ""

def cancel_if_unpaid(orders: dict, order_id: int) -> bool:
    # TODO 2：仅当 orders.get(order_id) == "UNPAID" 时更新为 "CANCELLED" 返回 True
    return False

print("1000000 ->", encode_base62(1000000))
orders = {1: "UNPAID", 2: "PAID"}
c1, c2 = cancel_if_unpaid(orders, 1), cancel_if_unpaid(orders, 2)
print("order 1:", orders[1], "changed=", c1)
print("order 2:", orders[2], "changed=", c2)`,
     explain:[
      {at:'ALPHABET =',to:'return False',text:'TODO：实现 Base62 编码和 CAS 关单状态守卫。'},
      {at:'print("1000000 ->", encode_base62(1000000))',to:'print("order 2:", orders[2], "changed=", c2)',text:'运行验证结果。'},
     ],
     solution:{
      code:`ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode_base62(n: int) -> str:
    if n == 0:
        return "0"
    chars = []
    while n > 0:
        chars.append(ALPHABET[n % 62])
        n //= 62
    return "".join(reversed(chars))

def cancel_if_unpaid(orders: dict, order_id: int) -> bool:
    if orders.get(order_id) == "UNPAID":
        orders[order_id] = "CANCELLED"
        return True
    return False

print("1000000 ->", encode_base62(1000000))
orders = {1: "UNPAID", 2: "PAID"}
c1, c2 = cancel_if_unpaid(orders, 1), cancel_if_unpaid(orders, 2)
print("order 1:", orders[1], "changed=", c1)
print("order 2:", orders[2], "changed=", c2)`,
      explain:[
       {at:'ALPHABET =',to:'return "".join(reversed(chars))',text:'对全局发号整数取 62 进制转码，零哈希冲突。'},
       {at:'def cancel_if_unpaid(',to:'return False',text:'检查并仅从 UNPAID 迁移到 CANCELLED，保护刚支付完成的订单。'},
       {at:'print("1000000 ->", encode_base62(1000000))',to:'print("order 2:", orders[2], "changed=", c2)',text:'打印测试验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'ms-sysdesign-1',
   q:'在设计高并发秒杀系统时，下面哪种库存扣减架构最能扛住瞬时十万 QPS 冲击？',
   options:['所有请求直连 MySQL 开启行锁排他更新','Redis Lua 原子预扣后进队列异步落库','用应用进程本地普通整数变量直接扣减','让每个用户先睡 3 秒随机时间再请求库'],
   why:['10 万并发直打 MySQL 会瞬间把连接池打满雪崩。','','多实例本地变量互不共享会严重超卖。','随机延迟仍然会让大量并发打垮数据库。'],
   answer:1,
   explain:'网关限流过滤恶意流量 → Redis Lua 原子防超卖与限购 → 抢到资格再发 MQ 异步持久化订单。',
   interview:'q-a5f621cc1a466d2b',
  },
  {
   id:'ms-sysdesign-2',
   q:'短链接系统跳转长链接时，为了能准确统计每次点击次数和来源，应该返回哪种 HTTP 状态码？',
   options:['301 永久重定向','302 临时重定向','403 禁止访问','502 上游网关异常'],
   why:['301 会被浏览器长期本地缓存，之后用户再次点击直接跳转而不经由短链服务器，导致统计丢失。','','403 表示拒绝访问。','502 表示服务端错误。'],
   answer:1,
   explain:'302（或 307）临时重定向每次点击都会请求短链服务，既方便统计点击数据也便于日后更换目标长链。',
   interview:'q-7138fcef812a175d',
  },
  {
   id:'ms-sysdesign-3',
   type:'multi',
   q:'实现“订单 30 分钟未支付自动取消”时，需要重点防范哪些边界问题？（多选）',
   options:['更新状态时附带 AND status=\'UNPAID\'','用户刚好同时支付要与取消任务互斥','取消成功后需把预占库存异步退回商品','把所有未支付订单放到单个大数组轮询'],
   why:['','','','把海量订单全放单个内存大数组一重启就全丢且扫不过来。'],
   answers:[0,1,2],
   explain:'带状态守卫的 CAS 更新防止误取消刚支付订单，同时记得退回预占库存。',
   interview:'q-86c77d0e210b4bb1',
  },
  {
   id:'ms-sysdesign-4',
   type:'judge',
   q:'给一条超热门微博的点赞计数拆成 16 个分片 Key（如 like:99:0 到 :15），点赞时随机选一个分片 INCR，查询总赞数时汇总这 16 个 Key（配合短期缓存），能大幅缓解 Redis 单 Key 热点瓶颈。',
   answer:true,
   explain:'热点 Key 拆分是解决单分片打满 CPU 的常用利器，写入分散到多个槽位、读取定期合并汇总。',
  },
  {
   id:'ms-sysdesign-5',
   type:'fill',
   q:'短链接系统用发号器生成全局唯一整型 ID 后，将其转换成包含 0-9、a-z、A-Z 共 62 个字符的 ____ 进制短码，能彻底避免长链哈希截断冲突。',
   accepted:['62','六十二'],
   explain:'62 进制 6 位字符可表示 568 亿个不同网址，简洁且无碰撞风险。',
  },
  {
   id:'ms-sysdesign-6',
   q:'系统设计面试开场被问“设计一个外卖订单系统”，第一步最应该做的是？',
   options:['直接画 Kafka 和分库分表架构图','先澄清核心功能与 QPS 数据规模','马上写出所有数据库建表完整字段','争论 Go、Java 和 Python 哪个更快'],
   why:['没弄清规模和边界就上复杂组件容易过度设计。','','一开始埋头写表细节会跑偏方向。','技术栈不是系统设计的核心重点。'],
   answer:1,
   explain:'先对齐功能范围（MVP）、读写比和 QPS/存储量级，后续所有技术选型才有据可依。',
   interview:'q-7effdfe28efadfc5',
  },
  {
   id:'ms-sysdesign-7',
   type:'judge',
   q:'一个接口平均 QPS 是 1000，按平均值配置服务器容量就足以安全度过晚高峰或秒杀活动。',
   answer:false,
   explain:'容量规划必须看峰值 QPS（往往是平均值的 5–10 倍甚至秒杀时的上百倍），并留足安全余量。',
  },
  {
   id:'ms-sysdesign-8',
   type:'code',
   q:'请实现一个内存版秒杀原子校验函数 trySeckill(stock *int, bought map[int64]bool, userID int64)：1) 若用户已买过返回 "repeat"；2) 若 *stock <= 0 返回 "sold-out"；3) 否则扣减 *stock 并标记已买返回 "ok"。',
   code:`// TODO: 实现秒杀防刷限购与防超卖核心判断`,
   reference:`func trySeckill(stock *int, bought map[int64]bool, userID int64) string {
	if bought[userID] {
		return "repeat"
	}
	if *stock <= 0 {
		return "sold-out"
	}
	*stock--
	bought[userID] = true
	return "ok"
}`,
   references:{
    go:`func trySeckill(stock *int, bought map[int64]bool, userID int64) string {
	if bought[userID] {
		return "repeat"
	}
	if *stock <= 0 {
		return "sold-out"
	}
	*stock--
	bought[userID] = true
	return "ok"
}`,
    java:`String trySeckill(int[] stock, Set<Long> bought, long userId) {
    if (bought.contains(userId)) {
        return "repeat";
    }
    if (stock[0] <= 0) {
        return "sold-out";
    }
    stock[0]--;
    bought.add(userId);
    return "ok";
}`,
    python:`def try_seckill(state: dict, user_id: int) -> str:
    if user_id in state["bought"]:
        return "repeat"
    if state["stock"] <= 0:
        return "sold-out"
    state["stock"] -= 1
    state["bought"].add(user_id)
    return "ok"`,
   },
   points:[
    '先判断用户是否已购买过（每人限购防重复）',
    '判断库存是否充足（防超卖）',
    '扣减库存并登记用户已购买状态',
   ],
   explain:'线上秒杀用 Redis Lua 脚本把这三步合并成单线程原子操作，毫秒级挡掉超卖和黄牛重复抢。',
  },
 ],
};
