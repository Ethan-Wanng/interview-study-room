import type {AiLevel} from '../journey';

export const mqEsQueryScore:AiLevel={
 id:'mq-es-query-score',
 title:'ES 布尔查询、BM25 打分与深分页游标优化',
 summary:'Query Context vs Filter Context 缓存利用、BM25 相关性要素与 search_after 替代 from+size',
 lessons:[
  {
   title:'写好 ES 查询语句第一课：Filter 上下文千万别和 Query 混在一起！',
   body:'一个常见电商搜索请求：“搜关键词 `耳机`，且必须是 `上架状态(status=1)`、价格 `100~500`、支持 `次日达`”。\n如果全写进 `must`（**Query 上下文**）：ES 会辛辛苦苦把 `status=1` 和价格区间也算一遍相关性 BM25 得分，还**用不上底层 Bitset 缓存**！\n高效正确写法是分清两个抽屉：\n一、`must / should`（Query Context）：放真正需要按相关性打分排先后的关键词（如 `耳机` 匹配正文/标题）；\n二、`filter`（Filter Context）：放所有“只问是非不管分数”的条件（状态、分类 ID、价格范围、时间范围）。ES 只求 True/False 并且会自动把高频 Filter 条件结果缓存为 Roaring Bitmap，性能差出数倍！',
  },
  {
   title:'为什么 ES 深翻页用 `from=100000 & size=20` 会把节点内存和 CPU 打爆？',
   body:'假设索引分成 5 个分片，客户一口气翻到了第 5000 页（`from=100000, size=20`）：\n因为分布在不同分片的数据彼此不知道全局谁排前谁排后，**每个分片都必须乖乖排序掏出前 100020 条**给协调节点（共 `5 * 100020 ≈ 50 万` 条），协调节点再全局排序丢掉前 100000 条只拿最后 20 条——越往后翻指数级雪崩（ES 默认 `max_result_window=10000` 强行拦截）！\n工业标准解法：\n1) 禁止无限制跳到一万页后（C 端搜索最多展示前 100 页，想精确找加过滤条件）；\n2) 需要无限滚动翻页时使用 **`search_after`**（把上一页最后一条的排序键 `[score, _id]` 传过去直接定位继续往后切，不靠全局丢弃；若要跨翻页快照一致还可以加 Point-In-Time `pit`）；离线导全量库则用 `Scroll` 或 `search_after + pit`。',
   code:`// 深分页避坑对照：
// 慢死模式：GET /items/_search { "from": 50000, "size": 20 }
// 高速模式：GET /items/_search { "size": 20, "sort": [{"score": "desc"}, {"id": "asc"}], "search_after": [8.42, 99120] }`,
   explain:[
    {at:'// 慢死模式：',text:'分布式各分片按偏移重排丢弃，内存 O(Shards * from) 飙升，很容易引发协调节点 OOM。'},
    {at:'// 高速模式：',text:'靠唯一兜底组合排序键（如 [score, id]）直接从上页末尾游标切片起取下 20 条，单次内存永远 O(size)！'},
   ],
  },
  {
   title:'自己动手写：一个基于复合游标（score DESC, id ASC）的 `search_after` 分页器',
   body:'按你选的语言补全 SearchAfterPage：模拟分布式汇聚后的有序文档列表，根据上一页传回的游标 `(afterScore, afterID)`（为空或首次默认全量起点），跳过游标之前的元素，仅返还下一页 size 条及新的下一页游标。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 PageAfter：严格按 (-score, id) 排序定位游标后第一条并截断 size 长度。',
       '在操场运行校验第 1 页与凭借第 1 页末尾游标精准续翻第 2 页无重复不漏行（尤其分值相等时的 id 兜底破平）。',
      ],
      expect:'page1=[d1(90) d2(80)] nextCursor=(80,2)\npage2=[d3(80) d4(50)] nextCursor=(50,4)',
     },
     code:`package main

import (
	"fmt"
	"sort"
)

type Hit struct {
	ID    int
	Name  string
	Score int
}

func SearchAfter(docs []Hit, hasCursor bool, afterScore, afterID, size int) []Hit {
	sorted := append([]Hit(nil), docs...)
	sort.Slice(sorted, func(i, j int) bool {
		if sorted[i].Score != sorted[j].Score {
			return sorted[i].Score > sorted[j].Score
		}
		return sorted[i].ID < sorted[j].ID
	})
	// TODO：若 hasCursor 为真，跳过所有在游标之前或等于游标的记录（Score > afterScore || (Score == afterScore && ID <= afterID)），从剩余处截取最多 size 条返回
	_ = hasCursor
	_ = afterScore
	_ = afterID
	_ = size
	return nil
}

func main() {
	docs := []Hit{{2, "d2", 80}, {4, "d4", 50}, {1, "d1", 90}, {3, "d3", 80}}
	p1 := SearchAfter(docs, false, 0, 0, 2)
	last := p1[len(p1)-1]
	p2 := SearchAfter(docs, true, last.Score, last.ID, 2)
	fmt.Printf("page1=[%s(%d) %s(%d)] nextCursor=(%d,%d)\\n", p1[0].Name, p1[0].Score, p1[1].Name, p1[1].Score, last.Score, last.ID)
	last2 := p2[len(p2)-1]
	fmt.Printf("page2=[%s(%d) %s(%d)] nextCursor=(%d,%d)\\n", p2[0].Name, p2[0].Score, p2[1].Name, p2[1].Score, last2.Score, last2.ID)
}`,
     explain:[
      {at:'package main',to:'return sorted[i].ID < sorted[j].ID',text:'全局确定性排序（分数相同必须带唯一 _id 二级排序破平，否则翻页会漏或重！）。'},
      {at:'// TODO：',to:'return nil',text:'TODO：定位到 strictly after cursor 的首条起取 size 条返回。'},
      {at:'func main() {',to:'last2.ID)',text:'专门包含两条 80 分同分记录 d2/d3，测试游标是否稳定衔接无漏行。'},
     ],
     solution:{
      code:`package main

import (
	"fmt"
	"sort"
)

type Hit struct {
	ID    int
	Name  string
	Score int
}

func SearchAfter(docs []Hit, hasCursor bool, afterScore, afterID, size int) []Hit {
	sorted := append([]Hit(nil), docs...)
	sort.Slice(sorted, func(i, j int) bool {
		if sorted[i].Score != sorted[j].Score {
			return sorted[i].Score > sorted[j].Score
		}
		return sorted[i].ID < sorted[j].ID
	})
	start := 0
	if hasCursor {
		for start < len(sorted) {
			d := sorted[start]
			if d.Score < afterScore || (d.Score == afterScore && d.ID > afterID) {
				break
			}
			start++
		}
	}
	end := start + size
	if end > len(sorted) {
		end = len(sorted)
	}
	return sorted[start:end]
}

func main() {
	docs := []Hit{{2, "d2", 80}, {4, "d4", 50}, {1, "d1", 90}, {3, "d3", 80}}
	p1 := SearchAfter(docs, false, 0, 0, 2)
	last := p1[len(p1)-1]
	p2 := SearchAfter(docs, true, last.Score, last.ID, 2)
	fmt.Printf("page1=[%s(%d) %s(%d)] nextCursor=(%d,%d)\\n", p1[0].Name, p1[0].Score, p1[1].Name, p1[1].Score, last.Score, last.ID)
	last2 := p2[len(p2)-1]
	fmt.Printf("page2=[%s(%d) %s(%d)] nextCursor=(%d,%d)\\n", p2[0].Name, p2[0].Score, p2[1].Name, p2[1].Score, last2.Score, last2.ID)
}`,
      explain:[
       {at:'package main',to:'return sorted[start:end]',text:'用复合键确定性排序 + 游标起止截断实现零全局跳行翻页。'},
       {at:'func main() {',to:'last2.ID)',text:'运行验证 d2(80) 与同分 d3(80) 严格按 ID 升序分居两页不冲突不遗漏。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 searchAfter 方法实现复合游标切片翻页。',
       '在操场运行校验输出。',
      ],
      expect:'p1=[d1:90, d2:80]\np2=[d3:80, d4:50]',
     },
     code:`import java.util.*;

public class Main {
    record Hit(int id, String name, int score) {}

    static List<Hit> searchAfter(List<Hit> docs, Integer aScore, Integer aId, int size) {
        List<Hit> s = new ArrayList<>(docs);
        s.sort((a, b) -> a.score() != b.score() ? Integer.compare(b.score(), a.score()) : Integer.compare(a.id(), b.id()));
        // TODO：若 aScore != null 则从符合 (score < aScore || (score == aScore && id > aId)) 起返回 size 条
        return List.of();
    }

    public static void main(String[] args) {
        List<Hit> docs = List.of(new Hit(2,"d2",80), new Hit(4,"d4",50), new Hit(1,"d1",90), new Hit(3,"d3",80));
        List<Hit> p1 = searchAfter(docs, null, null, 2);
        Hit last = p1.get(p1.size() - 1);
        List<Hit> p2 = searchAfter(docs, last.score(), last.id(), 2);
        System.out.println("p1=" + p1.stream().map(h -> h.name()+":"+h.score()).toList());
        System.out.println("p2=" + p2.stream().map(h -> h.name()+":"+h.score()).toList());
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'return List.of();',text:'TODO：利用复合排序规则和游标边界跳过前页返回下一批。'},
      {at:'public static void main(',to:'System.out.println("p2="',text:'验证两页翻页结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Hit(int id, String name, int score) {}

    static List<Hit> searchAfter(List<Hit> docs, Integer aScore, Integer aId, int size) {
        List<Hit> s = new ArrayList<>(docs);
        s.sort((a, b) -> a.score() != b.score() ? Integer.compare(b.score(), a.score()) : Integer.compare(a.id(), b.id()));
        List<Hit> out = new ArrayList<>();
        for (Hit h : s) {
            if (aScore == null || h.score() < aScore || (h.score() == aScore && h.id() > aId)) {
                out.add(h);
                if (out.size() == size) break;
            }
        }
        return out;
    }

    public static void main(String[] args) {
        List<Hit> docs = List.of(new Hit(2,"d2",80), new Hit(4,"d4",50), new Hit(1,"d1",90), new Hit(3,"d3",80));
        List<Hit> p1 = searchAfter(docs, null, null, 2);
        Hit last = p1.get(p1.size() - 1);
        List<Hit> p2 = searchAfter(docs, last.score(), last.id(), 2);
        System.out.println("p1=" + p1.stream().map(h -> h.name()+":"+h.score()).toList());
        System.out.println("p2=" + p2.stream().map(h -> h.name()+":"+h.score()).toList());
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'return out;',text:'先做复合降序破平，再用游标精准过滤。'},
       {at:'public static void main(',to:'System.out.println("p2="',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 search_after 方法实现复合键游标翻页。',
       '在操场运行校验输出。',
      ],
      expect:"p1=['d1:90', 'd2:80']\np2=['d3:80', 'd4:50']",
     },
     code:`def search_after(docs: list[tuple[int, str, int]], cursor, size: int):
    # docs elem: (id, name, score) -> 按 (-score, id) 排序
    s = sorted(docs, key=lambda x: (-x[2], x[0]))
    # TODO：cursor=(after_score, after_id)；返回 cursor 之后的最多 size 条
    return []

docs = [(2, "d2", 80), (4, "d4", 50), (1, "d1", 90), (3, "d3", 80)]
p1 = search_after(docs, None, 2)
p2 = search_after(docs, (p1[-1][2], p1[-1][0]), 2)
print("p1=" + str([f"{n}:{sc}" for _, n, sc in p1]))
print("p2=" + str([f"{n}:{sc}" for _, n, sc in p2]))`,
     explain:[
      {at:'def search_after(',to:'return []',text:'TODO：按降分加升序主键排序并按游标提取下一页。'},
      {at:'docs = [',to:'for _, n, sc in p2]))',text:'验证输出。'},
     ],
     solution:{
      code:`def search_after(docs: list[tuple[int, str, int]], cursor, size: int):
    s = sorted(docs, key=lambda x: (-x[2], x[0]))
    if cursor is None:
        return s[:size]
    asc, aid = cursor
    res = [x for x in s if x[2] < asc or (x[2] == asc and x[0] > aid)]
    return res[:size]

docs = [(2, "d2", 80), (4, "d4", 50), (1, "d1", 90), (3, "d3", 80)]
p1 = search_after(docs, None, 2)
p2 = search_after(docs, (p1[-1][2], p1[-1][0]), 2)
print("p1=" + str([f"{n}:{sc}" for _, n, sc in p1]))
print("p2=" + str([f"{n}:{sc}" for _, n, sc in p2]))`,
      explain:[
       {at:'def search_after(',to:'return res[:size]',text:'用 (-score, id) 作为唯一定界破平序列，防丢行重复。'},
       {at:'docs = [',to:'for _, n, sc in p2]))',text:'验证输出。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-es-query-score-1',
   q:'Elasticsearch 查询里过滤条件（例如商品必须在架 `status=1` 且价格区间 100~300）放在 `bool.filter` 里而不放 `bool.must` 里，最大性能收益在于？',
   options:['跳过算分并复用 Bitset 过滤缓存','把数据库变成纯单线程无索引循环','自动给每一个搜索结果增加 10 倍分','强迫引擎删掉索引文件腾内存空间'],
   why:['','Bitset 缓存让常见筛选快如闪电且完全不需要跑单线程循环。','filter 刚好不计算相关性评分 score，根本不给结果加分。','不会删任何索引文件。'],
   answer:0,
   explain:'`filter` 上下文免去多余的 BM25 打分计算且被 ES 自动维护进 Filter Cache（Roaring Bitmap 位图缓存），对于状态/分类/区间等非相关性约束提升极显著。',
   interview:'q-ce12f5e3bd470427',
  },
  {
   id:'mq-es-query-score-2',
   q:'当用户点击分页直接要求跳过前面 100,000 条取第 100,001~100,020 条时，用 `from + size` 会把集群压垮甚至直接被拒绝，原因在于？',
   options:['每个分片都要先排前十万条再汇聚裁切','磁盘一次不能顺着读超一万行字符串','Java 内存模型默认不能表示十万整数','HTTP 协议头最多支持传送四位分页号'],
   why:['','本地磁盘与 OS 可以正常顺序读写亿级数据；瓶颈在于分布式无状态归并排重开销。','int 类型早就突破二十亿上限，十万完全算极小整数。','HTTP 参数并没有四位整数限制。'],
   answer:0,
   explain:'协调节点要在 5 个分片各自要 100,020 条排完再丢弃 99.98%，随着深度翻倍算力和堆内存呈线性/平方级膨胀。',
   interview:'q-e852cae670f60f1e',
  },
  {
   id:'mq-es-query-score-3',
   type:'multi',
   q:'关于现代 Elasticsearch 相关性评分算法 **BM25** 的核心设计直觉，下面哪些符合算法常识？（多选）',
   options:['稀缺生僻词命中得分通常高于常见大路词','同一词在文中出现越多分数有饱和天花板','相比过长啰嗦的文档偏爱紧凑短字段命中','不管什么词全一律强行固定打零分忽略词频'],
   why:['','','','BM25 正是通过词频 TF 饱和曲线、逆文档频率 IDF 与字段长度归一化三大维度精细量化相关性得分。'],
   answers:[0,1,2],
   explain:'相比传统 TF-IDF 无限线性涨分，BM25 引入了 TF 词频饱和度曲线 k1 和文档长度归一化 b 参数，避免堆砌 1000 次关键词的水文霸榜！',
   interview:'q-dc8f488334ac56de',
  },
  {
   id:'mq-es-query-score-4',
   type:'judge',
   q:'使用 `search_after` 做深翻页时，排序条件只需写 `[{"_score": "desc"}]` 就够了，没必要再加上像 `_id` 或 `created_at + id` 这样绝对唯一的兜底 tie-breaker 破平字段。',
   answer:false,
   explain:'如果不加唯一破平字段，几十条打分完全一样的商品排序顺序在底层分片抖动下不稳定，拿最后一页的分做游标一划，就会把同分的漏掉或重复查出来！',
  },
  {
   id:'mq-es-query-score-5',
   type:'fill',
   q:'要优雅实现上万条甚至全列表无限制“无限下滑流瀑布式深翻页”，避免分布式重排 OOM 灾难，在 ES 中应该改用 ____ 参数配合全局唯一破平字段推进游标。',
   accepted:['search_after','Search After'],
   explain:'记住搭配唯一组合排序键和必要时开启 Point-In-Time (PIT) 保持多页快照视图一致。',
  },
  {
   id:'mq-es-query-score-6',
   q:'发现某条核心业务标题完全命中搜词，但在结果排位中却被文章正文里重复凑满词的 2 万字超长文本挤到后面，调优排序最直接有效的办法是？',
   options:['用 boost 或加权查询抬高标题权重','把全文每句话都复制十份再重插一遍','删掉索引里面的倒排词典直接扫全表','调大每次分页的窗口值到十万以上'],
   why:['','恶意往数据库灌重复垃圾数据只会彻底污染搜索真实生态。','删倒排词典等于丧失全文搜索引擎核心能力。','只调大单页分页窗口不改变谁排在第一页的打分排序。'],
   answer:0,
   explain:'利用 `multi_match` 写上 `"fields": ["title^3", "body"]` 给标题赋予 3 倍 boost 权重，简单精准符合人类搜索直觉。',
   interview:'q-ef1273fe7017c2a6',
  },
  {
   id:'mq-es-query-score-7',
   type:'short',
   q:'对比 ES 里的三种翻页机制：`from + size`、`Scroll` 和 `search_after`（可配 PIT）各自适用什么业务场景？',
   reference:'1) from + size：支持任意跳第几页，适合常规人工翻前 100 页（< 10000 条结果）以内的高并发实时搜索，超过一万条禁止使用以免拖爆内存；2) Scroll：生成历史快照，适合一次性海量全表导出离线对账（不支持用户随机跳转），不推荐在实时高并发接口用（长期保留旧快照会锁死段文件导致磁盘涨爆）；3) search_after（可配 Point-In-Time）：只保留轻量游标无深翻内存爆炸问题，结合 PIT 快照后既抗实时插入漂移又节省资源，官方推荐的无限下拉与全量导出首选。',
   points:['from+size 仅限前 1 万条内随机跳页搜索','Scroll 生成重快照只宜离线导数且长期占存储碎片，淘汰给新接口用','search_after + PIT 轻量无内存爆炸，最适合无线瀑布流与导出'],
   explain:'分清三者的适用边界，几乎是 ES 高级搜索岗必考题。',
  },
  {
   id:'mq-es-query-score-8',
   type:'code',
   q:'请编写简单 BM25 文档长度惩罚评分函数 SimpleBM25Term：给定词频 tf、逆文档权重 idf、当前字段长度 dl 与平均字段长度 avgdl（设 k1=1.2, b=0.75），计算单个词元得分 `idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))`。',
   code:`// TODO: 计算符合 BM25 词频饱和与长文归一化惩罚的相关性分值`,
   reference:`func SimpleBM25Term(tf, idf, dl, avgdl float64) float64 {
	if tf <= 0 || avgdl <= 0 {
		return 0
	}
	const k1, b = 1.2, 0.75
	norm := k1 * (1 - b + b*(dl/avgdl))
	return idf * (tf * (k1 + 1)) / (tf + norm)
}`,
   references:{
    go:`func SimpleBM25Term(tf, idf, dl, avgdl float64) float64 {
	if tf <= 0 || avgdl <= 0 {
		return 0
	}
	const k1, b = 1.2, 0.75
	norm := k1 * (1 - b + b*(dl/avgdl))
	return idf * (tf * (k1 + 1)) / (tf + norm)
}`,
    java:`double simpleBm25Term(double tf, double idf, double dl, double avgdl) {
    if (tf <= 0 || avgdl <= 0) return 0;
    double k1 = 1.2, b = 0.75;
    double norm = k1 * (1 - b + b * (dl / avgdl));
    return idf * (tf * (k1 + 1)) / (tf + norm);
}`,
    python:`def simple_bm25_term(tf: float, idf: float, dl: float, avgdl: float) -> float:
    if tf <= 0 or avgdl <= 0:
        return 0.0
    k1, b = 1.2, 0.75
    norm = k1 * (1 - b + b * (dl / avgdl))
    return idf * (tf * (k1 + 1)) / (tf + norm)`,
   },
   points:['tf=0 时不得分且拦截分母零异常','随着 tf 增大分母同期增长，自然封顶防关键词堆砌刷榜','较短紧扣标题（dl < avgdl）获得比注水长文更优得分'],
   explain:'看着公式一行就能明白，为什么短小的文章标题里命中一次关键词比 1 万字正文散落出现十次排名更靠前。',
  },
 ],
};

export const mqSyncCdc:AiLevel={
 id:'mq-sync-cdc',
 title:'MySQL -> ES 双写一致性、Binlog CDC 与重建索引',
 summary:'为什么直接业务双写常出不一致、基于 Canal/Debezium 的 Binlog CDC、版本控制与零停机别名切流重建',
 lessons:[
  {
   title:'从 MySQL 同步数据到 ES，四种常见方案优缺点一网打尽',
   body:'任何用 ES 的项目几乎都把 MySQL 当作权威主存储，ES 当作查询加速索引。怎么同步？\n一、**同步双写（不可取）**：改完 DB 直接同步调 ES API。缺点：ES 挂了或超时拖死业务写入，并发交错写回时还经常老版本盖掉新版本；\n二、**业务发 MQ 异步更新**：改完 DB 发条 MQ（若靠 Outbox 保必达），消费者批量 upsert 进 ES；\n三、**订阅 Binlog CDC（工业最推荐）**：用 Canal / Debezium 伪装成 MySQL 从库静默监听 Row-format Binlog → 丢进 Kafka → 消费者批量写 ES，**对现有业务零侵入**且能靠版本号保顺序防并发老数据覆盖！\n四、**定时增量扫描补偿**（`WHERE updated_at > last`）：作为前几种的补充或非实时报表够用，留意同秒边界和物理硬删漏抓坑。',
  },
  {
   title:'ES 改字段类型不能直接修改？零停机“别名双写切换”重建大法',
   body:'假设当初把 `tags` 字段类型错设成了 `keyword` 想改成 `text`，或者调整了主分片数——**ES 已经创建的索引字段类型和主分片数是锁死不能原地改的！**\n千万别在线上直接删索引重建引发白屏中断！标准零停机步骤：\n1) 所有代码读写**永远只认索引别名（Alias，比如 `products_live`）**，不写死物理版本索引名；\n2) 需要改结构时先建全新 `products_v2`，用 `_reindex` API 或全量回放把历史数据灌进 `v2`；\n3) 通过一次原子的 `/_aliases` 请求：**同一毫秒内把别名 `products_live` 从 v1 解绑、瞬间指到 v2**，服务无感知零秒停机！',
   code:`# ES 零停机无缝切流核心原子操作 (_aliases)
POST /_aliases
{ "actions": [
  { "remove": { "index": "products_v1", "alias": "products_live" } },
  { "add":    { "index": "products_v2", "alias": "products_live" } }
]}`,
   explain:[
    {at:'POST /_aliases',to:'"products_v1"',text:'同一原子接口里解除老索引绑定，不会出现两个索引同时命中返回两份重复商品。'},
    {at:'{ "add":',text:'无缝切流至新结构索引 v2；旧索引可保留观察数小时再安全 DELETE，一旦有问题也能一秒秒切回 v1！'},
   ],
  },
  {
   title:'自己动手写：一个基于单调版本号防乱序覆写的 Binlog CDC 同步处理器',
   body:'按你选的语言补全 CDCApplier.ApplyEvent：MySQL 同行更新事件在经由 MQ 并发乱序送往 ES 时，可能“v3 新版已经写进 ES 了，迟到的 v2 老版本才刚到达”。实现基于 `external_gte` 版本检查逻辑：仅当到来的事件 `version > curDoc.version` 时更新（或标记软删），否则丢弃过时陈旧事件防止数据回退变脏！',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 ApplyEvent：校验 event.Version > currentVersion 后应用 upsert/delete，过期乱序旧事件静默拦截跳过。',
       '在操场运行校验乱序到达下的最终一致性状态与拦截次数。',
      ],
      expect:'final doc1 -> name=Pro(v=3) skippedStale=1 deletedDocs=[2]',
     },
     code:`package main

import "fmt"

type Event struct {
	ID      int
	Op      string // "upsert" 或 "delete"
	Name    string
	Version int64
}

type Doc struct {
	Name    string
	Version int64
	Deleted bool
}

type CDCIndex struct {
	docs         map[int]Doc
	skippedStale int
}

func (ix *CDCIndex) Apply(ev Event) {
	// TODO：若当前已有记录 cur 且 ev.Version <= cur.Version，记 ix.skippedStale++ 并直接 return 拒收；否则更新 ix.docs[ev.ID]
}

func main() {
	ix := &CDCIndex{docs: map[int]Doc{}}
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Air", Version: 1})
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Pro", Version: 3})
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Plus", Version: 2}) // 迟到的 v2 乱序包
	ix.Apply(Event{ID: 2, Op: "delete", Version: 4})
	fmt.Printf("final doc1 -> name=%s(v=%d) skippedStale=%d doc2Deleted=%v\\n",
		ix.docs[1].Name, ix.docs[1].Version, ix.skippedStale, ix.docs[2].Deleted)
}`,
     explain:[
      {at:'package main',to:'skippedStale int',text:'维护当前索引文档版本字典与拦截到的陈旧消息计数。'},
      {at:'func (ix *CDCIndex) Apply(',to:'}',text:'TODO：执行单调版本比对，相当于 ES 的 version_type=external 乐观并发控制。'},
      {at:'func main() {',to:'ix.docs[2].Deleted)',text:'乱序测试：先收到 v3 再收到迟到的 v2，核查 v3 不被覆盖退化。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Event struct {
	ID      int
	Op      string
	Name    string
	Version int64
}

type Doc struct {
	Name    string
	Version int64
	Deleted bool
}

type CDCIndex struct {
	docs         map[int]Doc
	skippedStale int
}

func (ix *CDCIndex) Apply(ev Event) {
	if cur, ok := ix.docs[ev.ID]; ok && ev.Version <= cur.Version {
		ix.skippedStale++
		return
	}
	ix.docs[ev.ID] = Doc{
		Name:    ev.Name,
		Version: ev.Version,
		Deleted: ev.Op == "delete",
	}
}

func main() {
	ix := &CDCIndex{docs: map[int]Doc{}}
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Air", Version: 1})
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Pro", Version: 3})
	ix.Apply(Event{ID: 1, Op: "upsert", Name: "Plus", Version: 2})
	ix.Apply(Event{ID: 2, Op: "delete", Version: 4})
	fmt.Printf("final doc1 -> name=%s(v=%d) skippedStale=%d doc2Deleted=%v\\n",
		ix.docs[1].Name, ix.docs[1].Version, ix.skippedStale, ix.docs[2].Deleted)
}`,
      explain:[
       {at:'package main',to:'Deleted: ev.Op == "delete",',text:'仅接收严格高于已存记录版本号的事件，屏蔽网络乱序导致的回退覆盖污染。'},
       {at:'func main() {',to:'ix.docs[2].Deleted)',text:'运行校验输出（仅关注最终一致与防覆盖行为）。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 apply 方法完成版本递增单调保护。',
       '在操场运行校验输出。',
      ],
      expect:'doc1=Pro(v3) stale=1 doc2Del=true',
     },
     code:`import java.util.*;

public class Main {
    record Doc(String name, long ver, boolean del) {}
    static final Map<Integer, Doc> docs = new HashMap<>();
    static int stale = 0;

    static void apply(int id, String op, String name, long ver) {
        // TODO：若 docs 里已有 ver >= 当前 ver，stale++ 忽略，否则更新
    }

    public static void main(String[] args) {
        apply(1, "upsert", "Air", 1);
        apply(1, "upsert", "Pro", 3);
        apply(1, "upsert", "Plus", 2);
        apply(2, "delete", "", 4);
        System.out.println("doc1=" + docs.get(1).name() + "(v" + docs.get(1).ver() + ") stale=" + stale + " doc2Del=" + docs.get(2).del());
    }
}`,
     explain:[
      {at:'import java.util.*;',to:'// TODO：',text:'TODO：拒绝过时版本事件覆盖已生效新版本。'},
      {at:'public static void main(',to:'docs.get(2).del());',text:'运行检测。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Doc(String name, long ver, boolean del) {}
    static final Map<Integer, Doc> docs = new HashMap<>();
    static int stale = 0;

    static void apply(int id, String op, String name, long ver) {
        Doc cur = docs.get(id);
        if (cur != null && ver <= cur.ver()) {
            stale++;
            return;
        }
        docs.put(id, new Doc(name, ver, "delete".equals(op)));
    }

    public static void main(String[] args) {
        apply(1, "upsert", "Air", 1);
        apply(1, "upsert", "Pro", 3);
        apply(1, "upsert", "Plus", 2);
        apply(2, "delete", "", 4);
        System.out.println("doc1=" + docs.get(1).name() + "(v" + docs.get(1).ver() + ") stale=" + stale + " doc2Del=" + docs.get(2).del());
    }
}`,
      explain:[
       {at:'import java.util.*;',to:'docs.put(id, new Doc(name, ver, "delete".equals(op)));',text:'丢弃版本号落后的事件保护 ES 视图正确性。'},
       {at:'public static void main(',to:'docs.get(2).del());',text:'验证输出。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 apply 方法进行外部版本防逆序守卫。',
       '在操场运行校验输出。',
      ],
      expect:'doc1=Pro(v3) stale=1 doc2Del=True',
     },
     code:`docs = {}
stale = 0

def apply_event(doc_id: int, op: str, name: str, ver: int):
    global stale
    # TODO：ver <= cur.ver 时 stale += 1 跳过；否则写入最新记录

apply_event(1, "upsert", "Air", 1)
apply_event(1, "upsert", "Pro", 3)
apply_event(1, "upsert", "Plus", 2)
apply_event(2, "delete", "", 4)
print(f"doc1={docs[1]['name']}(v{docs[1]['ver']}) stale={stale} doc2Del={docs[2]['del']}")`,
     explain:[
      {at:'docs = {}',to:'apply_event(1, "upsert", "Air", 1)',text:'TODO：对比已存外部版本号，屏蔽滞后逆序事件覆写。'},
      {at:'apply_event(1, "upsert", "Pro", 3)',to:'doc2Del={docs[2][\'del\']}")',text:'校验输出。'},
     ],
     solution:{
      code:`docs = {}
stale = 0

def apply_event(doc_id: int, op: str, name: str, ver: int):
    global stale
    cur = docs.get(doc_id)
    if cur and ver <= cur["ver"]:
        stale += 1
        return
    docs[doc_id] = {"name": name, "ver": ver, "del": op == "delete"}

apply_event(1, "upsert", "Air", 1)
apply_event(1, "upsert", "Pro", 3)
apply_event(1, "upsert", "Plus", 2)
apply_event(2, "delete", "", 4)
print(f"doc1={docs[1]['name']}(v{docs[1]['ver']}) stale={stale} doc2Del={docs[2]['del']}")`,
      explain:[
       {at:'docs = {}',to:'docs[doc_id] = {"name": name, "ver": ver, "del": op == "delete"}',text:'结合外部分配单调递增 version 抗乱序到达。'},
       {at:'apply_event(1, "upsert", "Air", 1)',to:'doc2Del={docs[2][\'del\']}")',text:'运行验证。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'mq-sync-cdc-1',
   q:'要把在线业务数据库 MySQL 的高频商品修改稳妥异步地同步给 Elasticsearch 供前端搜索，对老业务代码侵略最低且可靠的路线是？',
   options:['靠 Canal/Debezium 订阅 Binlog','让业务每次改完先同步停下等搜索','干脆取消搜索改回 LIKE 全表遍历','每周日半夜停服人工导出后手工导'],
   why:['','同步双写直接将搜索集群抖动风险转嫁至核心 DB 事务与接口可用性。','全表 LIKE 无法扛起高并发搜索需求。','一周同步一次严重背离商品上新与上下架实时性要求。'],
   answer:0,
   explain:'基于 Binlog CDC（Change Data Capture）伪装成从库订阅变更经 MQ 批写 ES，解耦了主库业务开发，也不易因局部报错丢数。',
   interview:'q-255ea12bba3109d1',
  },
  {
   id:'mq-sync-cdc-2',
   q:'因为业务扩展需要把某个线上已运行的 ES 索引中 `city` 字段从 `text` 改回 `keyword`，且线上一秒搜索都不允许断掉，安全操作流程是？',
   options:['建新索引灌数再用 Alias 原子切流','半夜直接删光整个线上索引重来','手动登入服务器逐字节修改硬盘块','要求全量业务接口暂时关机十分钟'],
   why:['','删掉线上旧索引会在重建完之前的几十分钟彻底空白报错。','禁止直接手改底层倒排索引二进制 segment 文件。','没必要停机：Elasticsearch Alias 支持零停机瞬间切换。'],
   answer:0,
   explain:'使用逻辑别名（Alias）指向物理索引（如 `shop_live -> shop_v1`），线下开好新索引 `shop_v2` 灌完数据甚至开启双写追平增量后，发单一原子 `_aliases` 切流。',
   interview:'q-df91f29d9c73e36c',
  },
  {
   id:'mq-sync-cdc-3',
   type:'multi',
   q:'若同步机制靠业务代码直接往 ES 发起“双写并发更新”，在生产实践中往往暴露哪些顽固问题？（多选）',
   options:['并发线程乱序抵达导致老值覆盖新值','ES 短暂抖动拖拽核心交易接口报错','删表或批量 SQL 绕过应用层会漏同步','写成功 DB 但网络超时写 ES 难保证一致'],
   why:['','','',''],
   answers:[0,1,2,3],
   explain:'业务层同步双写既破坏了低延迟与容错边界，又无法防范绕过服务的脚本改库与跨库半失败，异步 CDC + 版本乐观锁才是根治正道。',
  },
  {
   id:'mq-sync-cdc-4',
   type:'judge',
   q:'依靠定时任务每隔 5 分钟用 `SELECT * FROM items WHERE updated_at > last_sync` 拉取同步进 ES，不需要额外注意任何问题——即使是物理硬删除的数据它也能自动感知并删掉 ES 记录。',
   answer:false,
   explain:'一旦业务用了物理 `DELETE FROM items WHERE id = ?`，数据库里根本留不下任何行和 `updated_at` 供轮询扫到，ES 里就会留下永远删不掉的幽灵僵尸数据！同步删除推荐软删字段或走 Binlog CDC。',
  },
  {
   id:'mq-sync-cdc-5',
   type:'fill',
   q:'类似 Canal 或 Debezium 这样的工具，通过监听解析 MySQL 的二进制日志变化实时捕捉增删改数据流并推往下游，这项模式行业统称为 ____（Change Data Capture）。',
   accepted:['CDC','cdc','Binlog CDC'],
   explain:'CDC 不仅能推给 Elasticsearch，还能用于向数据仓库、冷备份、和实时剔除失效缓存等零侵入下游。',
  },
  {
   id:'mq-sync-cdc-6',
   q:'异步经由 Kafka 多消费者并发把变更推入 ES 时，怎样从 ES 写入接口层面直接杜绝“旧更新延迟抵达后把刚写进去的新版覆盖回老版本”？',
   options:['请求携带数据库递增版与外部版本校验','把所有并发消费机全部关了停机保安全','靠客户端打印几行普通控制台警告信息','对写失败的直接无限循环原样覆盖写'],
   why:['','仅停机不能并发高效处理全量同步与乱序积压回放。','打警告信息阻止不了脏数据被老包覆写进索引。','原样盲覆盖恰好就会造成旧版把新版盖掉！'],
   answer:0,
   explain:'ES 支持传 `?version=dbVersion&version_type=external`，一旦收到的版本号不比现有值高，ES 内部直接报 `409 Conflict` 拒绝覆写，精准护住最新状态！',
  },
  {
   id:'mq-sync-cdc-7',
   type:'short',
   q:'写出从 MySQL 老数据到全新 Mapping 结构的 ES v2 索引执行“零停机无缝全量+增量重建迁移”的关键 4 个步骤。',
   reference:'1) 线上查询平时始终通过 Alias（如 goods_live）指向旧索引 goods_v1；2) 创建好新结构索引 goods_v2 并用同步工具或 _reindex 拉取历史存量数据；3) 期间新产生的增量变更利用 Binlog CDC 消费端临时往 v1 与 v2 双写追平（或记录迁移起止时间戳配合幂等版本覆盖补全窗口期改动）；4) 通过单次原子的 POST /_aliases 把 goods_live 从 v1 剥离切给 v2，验证正常后下线删掉 v1。',
   points:['平时查询一律只绑定 Alias 逻辑别名','创建 v2 新索引先跑历史全量迁移（_reindex/导入）','用双写或基于 Binlog 时间点增量追平差异','通过原子 _aliases 一瞬间完成无感切流'],
   explain:'别名解耦物理索引名 + 双写增量追平 + 原子切换，是所有底层索引与分库分表无缝升级的标准通用思路。',
  },
  {
   id:'mq-sync-cdc-8',
   type:'code',
   q:'请编写零停机重索引追平校验器 DiffStaleIDs：传入源主库当前有效 `{id -> version}` 快照与目标 ES 索引 `{id -> version}` 快照，找出来所有在 ES 漏掉（缺失）、或者 ES 版本落后于 DB 需要立即重放补齐（esVer < dbVer）的 ID 列表（升序返回）。',
   code:`// TODO: 比对主库与 ES 快照，找出遗漏或版本滞后的待补齐 ID`,
   reference:`func DiffStaleIDs(dbSnap, esSnap map[int]int64) []int {
	var diff []int
	for id, dbVer := range dbSnap {
		if esVer, ok := esSnap[id]; !ok || esVer < dbVer {
			diff = append(diff, id)
		}
	}
	sort.Ints(diff)
	return diff
}`,
   references:{
    go:`func DiffStaleIDs(dbSnap, esSnap map[int]int64) []int {
	var diff []int
	for id, dbVer := range dbSnap {
		if esVer, ok := esSnap[id]; !ok || esVer < dbVer {
			diff = append(diff, id)
		}
	}
	sort.Ints(diff)
	return diff
}`,
    java:`List<Integer> diffStaleIds(Map<Integer, Long> dbSnap, Map<Integer, Long> esSnap) {
    List<Integer> diff = new ArrayList<>();
    for (var e : dbSnap.entrySet()) {
        Long esVer = esSnap.get(e.getKey());
        if (esVer == null || esVer < e.getValue()) diff.add(e.getKey());
    }
    Collections.sort(diff);
    return diff;
}`,
    python:`def diff_stale_ids(db_snap: dict[int, int], es_snap: dict[int, int]) -> list[int]:
    return sorted(k for k, v in db_snap.items() if es_snap.get(k, -1) < v)`,
   },
   points:['对比两份映射定位缺失 Key','定位版本滞后 Key (esVer < dbVer)','升序产出最小差异修补集供补偿任务按需重推'],
   explain:'异步对账巡检脚本配合这种轻量差异检测，哪怕极端情况下发丢某条 Binlog 也能在分钟级自愈兜底闭环。',
  },
 ],
};
