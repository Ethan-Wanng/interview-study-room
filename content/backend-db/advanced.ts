import type {AiLevel} from '../journey';

// MySQL 与关系型数据库 · 高阶（第 7–9 关）：B+ 树与联合索引 → EXPLAIN 与慢 SQL 调优 → MVCC、锁与死锁复现。
export const dbIndex:AiLevel={
 id:'db-index',
 title:'B+ 树索引原理与联合索引设计',
 summary:'16KB 数据页、聚集与二级索引、回表、覆盖索引、最左前缀与失效陷阱',
 lessons:[
  {
   title:'为什么 InnoDB 用 B+ 树而不是二叉树或哈希表',
   body:'数据存在磁盘上，一次随机读盘比内存慢上万倍，索引设计的核心就是“把读盘次数降到最少”。\n一、为什么不用二叉树：千万行数据树高二十几层，查一次可能读二十次盘；B+ 树每个节点是一页（InnoDB 默认 16KB），非叶子页只存分隔键和页指针，能放上千个分叉，3–4 层就能装下千万行；\n二、为什么不用普通哈希表：哈希只支持等值 =，不支持 >、<、BETWEEN 和 ORDER BY 排序；B+ 树底层所有叶子页按大小排序并用双向链表串起来，范围扫描顺着指针往下读即可。',
  },
  {
   title:'聚集索引、辅助索引、回表与覆盖索引',
   body:'InnoDB 每张表必须有一个聚集索引（默认就是主键 PRIMARY KEY），它的叶子页里直接存放完整的一整行数据。\n你在其他列建的索引叫辅助索引（二级索引），它的叶子页里只存“索引列的值 + 主键 ID”。\n因此执行 SELECT * FROM users WHERE name = \'Tom\' 时要走两步：先查 idx_name 找到主键值 id，再拿 id 回聚集索引查出整行——第二步叫“回表”。\n如果你只查 SELECT id, name，这两个字段在 idx_name 的叶子里全都有，根本不需要回表，这就是“覆盖索引”，也是少写 SELECT * 的核心原因。',
   code:`CREATE TABLE users (
    id   BIGINT PRIMARY KEY,
    city VARCHAR(30) NOT NULL,
    name VARCHAR(40) NOT NULL,
    age  INT NOT NULL,
    INDEX idx_city_name (city, name)
);

SELECT id, name FROM users WHERE city = '上海';`,
   explain:[
    {at:'CREATE TABLE users (',to:'id   BIGINT PRIMARY KEY,',text:'主键 id 就是聚集索引的键，叶子直接存整行。'},
    {at:'city VARCHAR(30) NOT NULL,',to:'age  INT NOT NULL,',text:'普通业务字段。'},
    {at:'INDEX idx_city_name (city, name)',to:');',text:'联合辅助索引，叶子里存 (city, name, id)。'},
    {at:'SELECT id, name FROM users WHERE city = \'上海\';',text:'所需列全在 idx_city_name 叶子里，直接触发覆盖索引免回表。'},
   ],
  },
  {
   title:'联合索引与最左前缀原则',
   body:'联合索引 (a, b, c) 的排序规则像查字典：先按 a 排；a 相同再按 b 排；a、b 都相同再按 c 排。\n因此只有从最左边连续匹配，右边的列才局部有序：\n一、WHERE a = 1 AND b = 2：a、b 都能定位；\n二、WHERE b = 2 AND a = 1：优化器会自动重排，照样能用 (a, b)！看的不是 SQL 书写顺序，而是有没有包含最左列 a；\n三、WHERE a = 1 AND b > 5 AND c = 3：b 用了范围查询后，c 在这个范围内无序，c 不能继续用于快速定位（但 MySQL 5.6+ 会用索引下推 ICP 在引擎层先过滤 c，减少回表）；\n四、WHERE b = 2：跳过最左列 a，无法利用树形结构定位。',
  },
  {
   title:'联合索引列顺序怎么排：三原则',
   body:'接到一个查询 WHERE tenant_id = ? AND status = ? AND created_at >= ? ORDER BY created_at DESC：\n建索引记住三句话：\n一、等值放前面，范围放最后：tenant_id、status 是等值，created_at 是范围，所以放最后；\n二、过滤性（区分度）高的等值列优先放更左：tenant_id 有几千个值，status 只有 3 个值，把 tenant_id 放最左筛得最快；\n三、尽量兼顾 ORDER BY 和覆盖：索引 (tenant_id, status, created_at) 刚好把排序也利用上了，不会触发额外 filesort。',
  },
  {
   title:'哪些写法会让索引突然失效',
   body:'哪怕建了索引，这几种写法也会退化成全表/全索引扫描：\n一、对索引列套函数或运算：WHERE YEAR(created_at) = 2026 或 WHERE age + 1 = 20；应改写成 created_at >= \'2026-01-01\' AND created_at < \'2027-01-01\'；\n二、隐式类型转换：phone 是 VARCHAR，却写 WHERE phone = 13800000000（数字），MySQL 会把字符串列转成数字再比较，等价于套了函数；\n三、前导通配符：LIKE \'%科技\' 无法定位前缀，而 LIKE \'阿里%\' 可以走范围；\n四、OR 连接未全建索引的列：WHERE a = 1 OR d = 2，若 d 无索引只能全表扫；\n五、优化器估算要回表超过约 20%~30% 的行时，会主动放弃二级索引改走全表扫描。',
  },
  {
   title:'动手试试：用 EXPLAIN QUERY PLAN 亲眼验证索引命中与失效',
   body:'在内置 SQL 环境里建一张表，依次测试：无索引、建 (city, name) 联合索引、覆盖索引、跳过最左列以及对列套函数时的执行计划差异。',
   practice:{
    steps:[
     '点击「在操场运行」或连入本地 MySQL，执行下面脚本。',
     '对比每条查询输出的执行计划，注意 SEARCH / COVERING INDEX / SCAN 的变化。',
    ],
    expect:'全表扫描 vs SEARCH USING INDEX vs COVERING INDEX',
   },
   code:`CREATE TABLE users (id INT PRIMARY KEY, city VARCHAR(20), name VARCHAR(30), age INT);
INSERT INTO users VALUES
    (1, '上海', 'Tom', 20), (2, '上海', 'Amy', 22),
    (3, '北京', 'Bob', 25), (4, '深圳', 'Cat', 28);

CREATE INDEX idx_city_name ON users (city, name);

EXPLAIN SELECT * FROM users WHERE city = '上海';
EXPLAIN SELECT id, name FROM users WHERE city = '上海';
EXPLAIN SELECT * FROM users WHERE name = 'Tom';
EXPLAIN SELECT * FROM users WHERE SUBSTR(city, 1, 1) = '上';`,
   explain:[
    {at:'CREATE TABLE users',to:"(3, '北京', 'Bob', 25), (4, '深圳', 'Cat', 28);",text:'建表并准备样例数据。'},
    {at:'CREATE INDEX idx_city_name ON users (city, name);',text:'创建联合索引 (city, name)。'},
    {at:'EXPLAIN SELECT * FROM users WHERE city = \'上海\';',text:'命中索引定位，但需要 SELECT *，因此要回表。'},
    {at:'EXPLAIN SELECT id, name FROM users WHERE city = \'上海\';',text:'只查 id 和 name，满足覆盖索引，免回表。'},
    {at:'EXPLAIN SELECT * FROM users WHERE name = \'Tom\';',text:'跳过最左列 city，无法使用联合索引定位。'},
    {at:'EXPLAIN SELECT * FROM users WHERE SUBSTR(city, 1, 1) = \'上\';',text:'对索引列 city 套函数，导致索引失效。'},
   ],
  },
 ],
 quiz:[
  {
   id:'db-index-1',
   q:'InnoDB 选择 B+ 树而不是平衡二叉树作为默认索引结构，最核心的优势是？',
   options:['单个节点扇出大、树矮省盘','写法简单占用代码行数少','无须搭配内存缓存使用','支持单行存无限长文本字段'],
   why:['','B+ 树维护分裂与合并比二叉树更复杂。','InnoDB 依然重度依赖 Buffer Pool 缓存数据页。','每页大小受限，过长字段照样要走溢出页。'],
   answer:0,
   explain:'B+ 树一页（16KB）能存上千个指针，3–4 层就能索引千万行，极大减少了磁盘 I/O 次数。',
   interview:'q-688f9f1b3801c7e8',
  },
  {
   id:'db-index-2',
   q:'表 users 主键为 id，在 name 上建了普通索引。执行 SELECT id, name FROM users WHERE name = \'Tom\' 时，关于回表的说法正确的是？',
   options:['需要回表才能拿到 id','无需回表，走覆盖索引','无法走索引直接全表扫','先锁全表再扫描聚集索引'],
   why:['二级索引叶子节点本身就存储了主键值 id，不需要回表。','','name 等值查询可以直接命中二级索引。','普通 SELECT 快照读不锁全表。'],
   answer:1,
   explain:'二级索引叶子天然包含“索引列 + 主键 ID”，因此 SELECT id, name 完全被索引覆盖，无需回表。',
   interview:'q-fb57f5db74209f3d',
  },
  {
   id:'db-index-3',
   type:'multi',
   q:'表上有联合索引 (a, b, c)，下面哪些查询条件能用该索引进行树形范围定位？（多选）',
   options:['WHERE a = 1 AND b = 2','WHERE b = 2 AND a = 1','WHERE a = 1 AND b > 5','WHERE b = 2 AND c = 3'],
   why:['','','','跳过最左列 a 时，(b, c) 在索引中不是全局有序的，无法树形定位。'],
   answers:[0,1,2],
   explain:'最左前缀看是否包含连续的最左列，与 WHERE 中书写的顺序无关（优化器会重排）。',
   interview:'q-15fd859316b9b092',
  },
  {
   id:'db-index-4',
   type:'judge',
   q:'给整数列 age 加了索引，写 WHERE age + 1 = 20 依然可以顺利通过 B+ 树快速定位到 age = 19 的行。',
   answer:false,
   explain:'对索引列做算术运算会让索引失效，应该把计算移到等号右侧：WHERE age = 20 - 1。',
  },
  {
   id:'db-index-5',
   type:'fill',
   q:'MySQL 5.6 引入的“索引条件下推”英文缩写是 ____，它允许在存储引擎层先用索引中其余列过滤后再决定是否回表。',
   accepted:['ICP','icp'],
   explain:'Index Condition Pushdown（ICP）在 EXPLAIN 的 Extra 列中显示为 Using index condition。',
  },
  {
   id:'db-index-6',
   q:'手机号列 phone 的类型是 VARCHAR(20) 且有索引，下面哪条 SQL 会发生隐式类型转换导致索引失效？',
   options:['WHERE phone = \'13800001111\'','WHERE phone = 13800001111','WHERE phone LIKE \'138%\'','WHERE phone IN (\'138\',\'139\')'],
   why:['字符串列传字符串常量，类型匹配可走索引。','','前缀匹配不以通配符开头，可以走范围索引。','列表元素都是字符串，类型一致可走索引。'],
   answer:1,
   explain:'MySQL 遇到字符串与数字比较时，会把字符串列隐式转换成浮点数再比较，等价于对列套函数。',
  },
  {
   id:'db-index-7',
   type:'judge',
   q:'索引建得越多越好，给表的每一列都单独建一个单列索引能保证所有查询都飞快。',
   answer:false,
   explain:'每多一个索引都会增加 INSERT/UPDATE/DELETE 维护多棵 B+ 树的写入开销和磁盘占用，还会干扰优化器选路。',
  },
  {
   id:'db-index-8',
   type:'code',
   q:'请写两条 SQL：先为 orders(tenant_id, status, created_at, amount) 创建一条最优联合索引，以加速“按租户和状态筛选最近 7 天订单并按创建时间排序”；再写一条改写后的范围查询 SQL，避免使用 YEAR(created_at) = 2026 导致索引失效。',
   code:`-- TODO 1：创建合适顺序的联合索引
CREATE INDEX ...;

-- TODO 2：查询 tenant_id = 10, status = 'paid' 在 2026 年全年的订单 id 与 amount（不使用函数包裹索引列）
SELECT ...;`,
   reference:`CREATE INDEX idx_tenant_status_created ON orders (tenant_id, status, created_at);

SELECT id, amount
FROM orders
WHERE tenant_id = 10
  AND status = 'paid'
  AND created_at >= '2026-01-01 00:00:00'
  AND created_at <  '2027-01-01 00:00:00'
ORDER BY created_at DESC;`,
   points:[
    '联合索引列顺序为 (tenant_id, status, created_at)（等值在前，范围在后）',
    '避免使用 YEAR(created_at) = 2026，改用左闭右开时间范围',
    '按需要只查询 id, amount 等必要列',
   ],
   explain:'等值列放左侧、范围/排序列放右侧，同时把时间条件写成半开区间范围查询。',
   interview:'q-cd952018025fce71',
  },
 ],
};

export const dbExplain:AiLevel={
 id:'db-explain',
 title:'EXPLAIN 执行计划、慢查询与深分页调优',
 summary:'读懂 type/key/rows/Extra、消灭 filesort、游标分页与延迟关联',
 lessons:[
  {
   title:'慢 SQL 调优第一步：从慢查询日志拿证据',
   body:'别靠感觉猜哪条 SQL 慢。MySQL 开启慢查询日志（slow_query_log=ON，long_query_time=0.5）后，所有超时 SQL 以及它扫描了多少行（Rows_examined）都会记下来。\n挑出“总耗时 = 执行次数 × 单次耗时”排在最前面的 Top SQL，再去用 EXPLAIN 分析，投入产出比最高。',
   code:`SHOW VARIABLES LIKE 'slow_query_log';
SHOW VARIABLES LIKE 'long_query_time';`,
   explain:[
    {at:'SHOW VARIABLES LIKE \'slow_query_log\';',text:'检查慢查询日志是否已开启。'},
    {at:'SHOW VARIABLES LIKE \'long_query_time\';',text:'查看判定为慢 SQL 的阈值（秒），生产常设 0.2～1 秒。'},
   ],
  },
  {
   title:'看懂 EXPLAIN 最关键的四列：type、key、rows、Extra',
   body:'在 SQL 前加 EXPLAIN 看计划（MySQL 8.0.18+ 还可以用 EXPLAIN ANALYZE 真正执行并打印每步实际耗时）：\n一、type（访问类型，由快到慢）：system / const（主键或唯一索引等值查一行）→ eq_ref（JOIN 时用主键）→ ref（普通索引等值）→ range（索引范围）→ index（扫整棵索引树）→ ALL（全表扫描，通常必须改）；\n二、key：实际选中的索引，NULL 代表没用索引；\n三、rows：估算要扫描的行数，越小越好；\n四、Extra：Using index（覆盖索引，极好）；Using index condition（索引下推）；Using filesort（需额外排序，危险信号）；Using temporary（建了临时表，多见于 GROUP BY/DISTINCT 未走索引）。',
  },
  {
   title:'深分页为什么慢到超时，怎么改？',
   body:'LIMIT 1000000, 20 并不是直接跳到第 100 万条：数据库必须先读出并回表组装前 1000020 行，再丢掉前 100 万行！翻页越深越慢，CPU 和 I/O 全浪费在被丢弃的行上。\n两种工程级解法：\n一、游标分页（键集分页，最推荐）：前端翻下一页时带上上一页最后一条的主键 last_id，SQL 直接写 WHERE id > last_id ORDER BY id LIMIT 20，无论翻到第几页都只扫 20 行；\n二、延迟关联（必须支持跳页时）：先用覆盖索引在子查询里只查出那一页的 20 个 id（不回表），再跟原表 JOIN 取完整行。',
   code:`SELECT id, user_id, amount
FROM orders
WHERE id > 10000020
ORDER BY id ASC
LIMIT 20;

SELECT o.*
FROM orders o
JOIN (
    SELECT id FROM orders WHERE status = 'paid' ORDER BY id LIMIT 1000000, 20
) t ON o.id = t.id;`,
   explain:[
    {at:'SELECT id, user_id, amount',to:'LIMIT 20;',text:'写法一（游标分页）：利用主键直接定位起点，恒定只扫描 20 行。'},
    {at:'SELECT o.*',to:') t ON o.id = t.id;',text:'写法二（延迟关联）：子查询走覆盖索引只扫 id，回表只发生在最终的 20 行上。'},
   ],
  },
  {
   title:'自己动手写：把一条慢 SQL 彻底改快',
   body:'下面这条慢查询同时踩中了“套函数索引失效 + SELECT * 回表 + 深分页 LIMIT OFFSET + 不稳定排序”。请补全改写后的两条高效 SQL。',
   practice:{
    steps:[
     '分析原 SQL 为什么无法走索引且会触发全表扫描与深分页。',
     '在操场运行改写后的对比 SQL，并检查执行计划。',
    ],
    expect:'改写后走覆盖索引与游标定位',
   },
   code:`-- 原慢 SQL：
-- SELECT * FROM orders WHERE DATE(created_at) = '2026-05-01' AND status = 'paid' ORDER BY created_at LIMIT 100000, 20;

-- TODO 1：改写为非函数范围查询 + 只查 id, user_id, amount + 游标分页（假设上页最后一条 id=500000, created_at='2026-05-01 12:00:00'）
SELECT ...;`,
   explain:[
    {at:'-- SELECT * FROM orders',text:'原慢 SQL 对 created_at 套了 DATE() 函数、全字段读取且使用了大偏移量。'},
    {at:'SELECT ...;',text:'TODO：改写成覆盖范围查询 + 联合游标分页。'},
   ],
   solution:{
    code:`SELECT id, user_id, amount, created_at
FROM orders
WHERE status = 'paid'
  AND created_at >= '2026-05-01 00:00:00'
  AND created_at < '2026-05-02 00:00:00'
  AND (created_at > '2026-05-01 12:00:00' OR (created_at = '2026-05-01 12:00:00' AND id > 500000))
ORDER BY created_at ASC, id ASC
LIMIT 20;`,
    explain:[
     {at:'SELECT id, user_id, amount, created_at',to:'FROM orders',text:'去掉 SELECT *，只取展示所需字段，配合 (status, created_at) 索引大幅提速。'},
     {at:'WHERE status = \'paid\'',to:'AND created_at < \'2026-05-02 00:00:00\'',text:'把 DATE(created_at) 改为左闭右开范围，使索引生效。'},
     {at:'AND (created_at > \'2026-05-01 12:00:00\' OR (created_at = \'2026-05-01 12:00:00\' AND id > 500000))',text:'按 (created_at, id) 复合游标向后翻页，即使同一秒有多笔订单也不会漏行。'},
     {at:'ORDER BY created_at ASC, id ASC',to:'LIMIT 20;',text:'确定性排序并只取 20 条。'},
    ],
   },
  },
  {
   title:'慢 SQL 优化标准排查清单（SOP）',
   body:'面试被问“线上发现一条慢 SQL 怎么排查”，按这五步回答：\n一、确认范围：看慢查询日志的扫描行数、执行频率，确认是不是锁等待导致（SHOW PROCESSLIST）；\n二、看计划：EXPLAIN / EXPLAIN ANALYZE 检查 type、key、rows、Extra；\n三、索引与 SQL 改写：补齐最左匹配联合索引、去掉对索引列的函数/隐式转换、只取所需列走覆盖索引、深分页改游标或延迟关联、消灭循环 N+1；\n四、验证副作用：检查新增索引对表写入 TPS 的影响，必要时合并冗余索引；\n五、架构兜底：单表太大走归档冷热分离、加 Redis 缓存、读写分离或拆分查询到 ES。',
  },
 ],
 quiz:[
  {
   id:'db-explain-1',
   q:'在 EXPLAIN 的输出结果中，哪一项的 type 值代表性能最差的全表扫描？',
   options:['const','range','index','ALL'],
   why:['const 通过主键或唯一索引定位单行，是最快级别。','range 表示按索引做范围扫描，一般可接受。','index 表示扫整棵索引树，通常仍比扫整张聚簇表小。',''],
   answer:3,
   explain:'type = ALL 表示全表扫描聚集索引，数据量大时通常需要补充或改写索引。',
   interview:'q-30e09e7fac732f1d',
  },
  {
   id:'db-explain-2',
   q:'EXPLAIN 的 Extra 列出现 Using filesort，最准确的含义是？',
   options:['需要把全部结果写入硬盘临时文件','无法直接利用索引顺序需要额外排序','触发了跨磁盘的全文模糊检索','查询命中了覆盖索引无需再回表'],
   why:['filesort 只是表示没有利用索引的有序性，数据量小在内存排，大才溢写磁盘。','','filesort 与全文检索无关。','覆盖索引显示为 Using index。'],
   answer:1,
   explain:'Using filesort 说明 ORDER BY 的顺序未能沿用索引顺序，需要在内存或磁盘做额外排序，常通过调整联合索引列顺序消除。',
  },
  {
   id:'db-explain-3',
   type:'multi',
   q:'面对 LIMIT 5000000, 20 这种深分页慢查询，哪些优化方案合理？（多选）',
   options:['采用上次末尾 id 的游标分页','先查子查询覆盖 id 再延迟关联','直接把 LIMIT 改写为 OFFSET','对历史过期数据做冷热分离归档'],
   why:['','','LIMIT m, n 与 LIMIT n OFFSET m 在执行代价上等价，一样慢。',''],
   answers:[0,1,3],
   explain:'游标分页、延迟关联减少回表行数、冷热分离减表体积均有效；单纯换 OFFSET 语法毫无帮助。',
   interview:'q-f040a7419f630ff3',
  },
  {
   id:'db-explain-4',
   type:'judge',
   q:'EXPLAIN 只会输出优化器估算的计划和 rows，不会真正执行 SQL；而 EXPLAIN ANALYZE 会实际执行 SQL 并返回真实耗时。',
   answer:true,
   explain:'对带写操作（UPDATE/DELETE）做分析时注意别直接跑 ANALYZE，或包在会 ROLLBACK 的事务里。',
  },
  {
   id:'db-explain-5',
   type:'fill',
   q:'在 MySQL 中查看当前正在执行的连接和它们是否处于等待锁（Locked）状态的命令是 SHOW ____;',
   accepted:['PROCESSLIST','processlist','FULL PROCESSLIST','full processlist'],
   explain:'SHOW FULL PROCESSLIST 能立刻看出有没有长事务、慢查询或大批线程卡在 Waiting for table/row lock。',
  },
  {
   id:'db-explain-6',
   q:'下面哪种 Extra 提示说明某次查询完全不需要回表取整行数据？',
   options:['Using where','Using index','Using temporary','Using filesort'],
   why:['Using where 表示服务器层还要按条件再过滤。','','Using temporary 表示需要额外临时表（常见于未走索引的 GROUP BY）。','Using filesort 表示需要额外排序。'],
   answer:1,
   explain:'Using index 代表覆盖索引命中，只读辅助索引即可返回全部结果。',
   interview:'q-f1cc3f9a2d2ad8cc',
  },
  {
   id:'db-explain-7',
   type:'judge',
   q:'把 ORDER BY id LIMIT 1000000, 20 改写为子查询先取 20 个 id 再 JOIN 原表，虽然也要扫索引里的 100 万条记录，但省去了前 100 万次的回表开销。',
   answer:true,
   explain:'这就是延迟关联的核心收益：二级索引比整行聚簇表窄得多且免去了大量随机回表 I/O。',
  },
  {
   id:'db-explain-8',
   type:'code',
   q:'请用“延迟关联”把下面这条深分页慢查询改写成先通过覆盖索引只取 id、再关联原表取整行字段的 SQL（orders 上已有联合索引 idx_status_id(status, id)）。',
   code:`-- 原 SQL：SELECT id, user_id, amount, status FROM orders WHERE status = 'paid' ORDER BY id LIMIT 1000000, 20;
-- TODO: 改写为延迟关联
SELECT ...`,
   reference:`SELECT o.id, o.user_id, o.amount, o.status
FROM orders o
JOIN (
    SELECT id
    FROM orders
    WHERE status = 'paid'
    ORDER BY id
    LIMIT 1000000, 20
) t ON o.id = t.id
ORDER BY o.id;`,
   points:[
    '子查询只 SELECT id 并利用 status、id 排序分页',
    '外层按主键 o.id = t.id 回表关联原表',
    '明确写出需要的列而非 SELECT *',
   ],
   explain:'子查询走 idx_status_id 覆盖索引只扫 id，外层仅对命中的 20 个主键回表。',
   interview:'q-3338596b521f2957',
  },
 ],
};

export const dbMvccLock:AiLevel={
 id:'db-mvcc-lock',
 title:'隔离级别、MVCC、行锁间隙锁与死锁复现',
 summary:'四大隔离级别、MVCC 读视图、各种锁与双窗口死锁复现加重试',
 lessons:[
  {
   title:'并发读写的三类异常与四种隔离级别',
   body:'多事务并发时有三类读取问题：\n一、脏读：读到了别人还没 COMMIT 的数据（对方一回滚就成了假数据）；\n二、不可重复读：同一事务里两次读同一行，中间被别人改并提交，两次值变了；\n三、幻读：同一事务里两次按同一范围查询，中间别人插入了新行，多出“幻影”行。\nSQL 四个隔离级别越往下越严格：\nRU（读未提交）→ RC（读已提交，解决脏读）→ RR（可重复读，InnoDB 默认，普通读解决不可重复读，加锁读靠间隙锁防幻读）→ Serializable（串行化，吞吐最低）。',
  },
  {
   title:'MVCC：InnoDB 如何做到读写互不阻塞',
   body:'普通 SELECT 在 RC 和 RR 下都不加锁，靠 MVCC（多版本并发控制）读“快照”。\n每行隐藏两个关键列：最近修改事务 ID（trx_id）和指向上一版本的回滚指针（roll_pointer）。每次改数据时，旧版本留在 undo log 里形成一条“版本链”。\n开启查询时，InnoDB 生成一个 ReadView（记录此刻活跃未提交的事务 ID 列表）：沿着版本链往回找，直到找到“在我生成视图前就已提交”或“我自己改的”版本。\nRC 与 RR 的唯一区别：RC 每次 SELECT 都生成新的 ReadView（总能看到别人刚提交的）；RR 只在第一次 SELECT 时生成一次 ReadView 并全程复用，因此同一事务里读多少次快照都一样。',
  },
  {
   title:'当前读与 InnoDB 的锁家族',
   body:'普通 SELECT 是快照读；而 UPDATE / DELETE / INSERT 以及 SELECT ... FOR UPDATE / FOR SHARE 叫“当前读”，必须读最新已提交版并加锁。\n锁的分类按维度分：\n一、兼容性：共享锁（S，读锁，互相兼容）与排他锁（X，写锁，与任何锁冲突）；\n二、表级标记：意向锁（IS/IX），加行锁前先在表上挂牌子，让想锁整张表的人一眼知道不用逐行检查；\n三、行锁范围（加在索引记录上！）：记录锁（锁单条索引记录）、间隙锁（Gap Lock，锁两条记录之间的空隙防止插入）、临键锁（Next-Key Lock = 记录锁 + 前面间隙，RR 默认加锁方式）。',
  },
  {
   title:'线上重大事故：更新条件无索引导致“锁整张表”',
   body:'因为 InnoDB 的行锁是加在索引记录上的！如果 UPDATE orders SET status=1 WHERE remark=\'test\' 而 remark 上没有索引：\n在 RR 隔离级别下，InnoDB 只能扫描整张聚集索引树，把扫描过的每一条记录和间隙全加上临键锁！效果几乎等于锁住整张表，所有并发下单和更新瞬间卡死超时。\n防范措施：所有高频 UPDATE / DELETE 的 WHERE 列务必建索引，或先查出主键 ID 再按主键更新。',
  },
  {
   title:'双窗口亲手复现一次死锁，并学会看懂死锁日志',
   body:'把本地 MySQL 开两个终端窗口（Session A 和 Session B），按顺序执行下面四步，你会立刻收到经典报错 ERROR 1213 (40001): Deadlock found。\n接着在任意窗口执行 SHOW ENGINE INNODB STATUS\\G，找到 LATEST DETECTED DEADLOCK 区块，就能看到是哪两条 SQL 互相持有对方想要的锁。',
   practice:{
    steps:[
     '确保 MySQL 容器 be-lab-mysql 正在运行，建表 CREATE TABLE acc (id INT PRIMARY KEY, bal INT); 插入 (1, 100), (2, 100)。',
     '开两个终端分别执行 docker exec -it be-lab-mysql mysql -uroot -plab_password shop。',
     '按代码中的 A1 → B1 → A2 → B2 顺序依次输入，观察 B2 执行后立刻触发死锁回滚。',
     '运行 SHOW ENGINE INNODB STATUS\\G 查看死锁分析细节。',
    ],
    expect:'ERROR 1213 (40001): Deadlock found when trying to get lock; try restarting transaction',
   },
   code:`-- Session A (第一步 A1)
BEGIN;
UPDATE acc SET bal = bal - 10 WHERE id = 1;

-- Session B (第二步 B1)
BEGIN;
UPDATE acc SET bal = bal - 10 WHERE id = 2;

-- Session A (第三步 A2，会阻塞等待 B)
UPDATE acc SET bal = bal + 10 WHERE id = 2;

-- Session B (第四步 B2，形成等待环，立刻死锁回滚！)
UPDATE acc SET bal = bal + 10 WHERE id = 1;`,
   explain:[
    {at:'-- Session A (第一步 A1)',to:'UPDATE acc SET bal = bal - 10 WHERE id = 1;',text:'A 开启事务并持有 id=1 的排他锁。'},
    {at:'-- Session B (第二步 B1)',to:'UPDATE acc SET bal = bal - 10 WHERE id = 2;',text:'B 开启事务并持有 id=2 的排他锁。'},
    {at:'-- Session A (第三步 A2，会阻塞等待 B)',to:'UPDATE acc SET bal = bal + 10 WHERE id = 2;',text:'A 尝试锁 id=2，被 B 堵住进入等待。'},
    {at:'-- Session B (第四步 B2，形成等待环，立刻死锁回滚！)',to:'UPDATE acc SET bal = bal + 10 WHERE id = 1;',text:'B 尝试锁 id=1，等待链 A→B→A 成环，InnoDB 死锁检测立刻回滚代价更小的事务。'},
   ],
  },
  {
   title:'自己动手写：按固定顺序加锁 + 死锁自动重试',
   body:'批量更新多行数据时，如果请求 1 按 (2, 1) 加锁、请求 2 按 (1, 2) 加锁就会死锁。解决死锁的两招：\n一、加锁前先把目标 ID 从小到大排序（打破环路等待）；\n二、对数据库返回的 1213 死锁错误做有限次重试。\n按你选的语言补全下面可运行的“排序加锁 + 死锁重试”代码。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 runWithRetry：遇到死锁错误 errDeadlock 时最多重试 3 次，且确保按 min/max 顺序操作账号。',
       '在操场直接运行验证结果。',
      ],
      expect:'重试后转账成功：A=70 B=130',
     },
     code:`package main

import (
	"errors"
	"fmt"
)

var errDeadlock = errors.New("deadlock 1213")

func orderedPair(a, b int) (int, int) {
	// TODO 1：返回从小到大排序后的两个 ID
	return a, b
}

func runWithRetry(maxAttempts int, fn func(attempt int) error) error {
	// TODO 2：循环最多 maxAttempts 次执行 fn；仅当返回 errDeadlock 时继续重试，成功或遇其他错误立即返回
	return nil
}

func main() {
	first, second := orderedPair(9, 3)
	fmt.Printf("有序加锁顺序：%d -> %d\\n", first, second)
	err := runWithRetry(3, func(attempt int) error {
		if attempt < 2 {
			return errDeadlock
		}
		return nil
	})
	fmt.Println("重试后成功:", err == nil)
}`,
     explain:[
      {at:'package main',to:'var errDeadlock = errors.New("deadlock 1213")',text:'定义模拟死锁错误 1213。'},
      {at:'func orderedPair(a, b int) (int, int) {',to:'return a, b',text:'TODO 1：对两个资源 ID 排序统一加锁方向，避免交叉成环。'},
      {at:'func runWithRetry(',to:'return nil',text:'TODO 2：仅对死锁冲突做有限次重试。'},
      {at:'func main() {',to:'fmt.Println("重试后成功:", err == nil)',text:'运行验证有序加锁和第 2 次重试后恢复成功。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
)

var errDeadlock = errors.New("deadlock 1213")

func orderedPair(a, b int) (int, int) {
	if a > b {
		return b, a
	}
	return a, b
}

func runWithRetry(maxAttempts int, fn func(attempt int) error) error {
	var lastErr error
	for i := 1; i <= maxAttempts; i++ {
		err := fn(i)
		if err == nil || !errors.Is(err, errDeadlock) {
			return err
		}
		lastErr = err
	}
	return lastErr
}

func main() {
	first, second := orderedPair(9, 3)
	fmt.Printf("有序加锁顺序：%d -> %d\\n", first, second)
	err := runWithRetry(3, func(attempt int) error {
		if attempt < 2 {
			return errDeadlock
		}
		return nil
	})
	fmt.Println("重试后成功:", err == nil)
}`,
      explain:[
       {at:'package main',to:'var errDeadlock = errors.New("deadlock 1213")',text:'导入标准库并定义模拟死锁错误。'},
       {at:'func orderedPair(a, b int) (int, int) {',to:'return a, b',text:'统一按 ID 升序加锁，消除多个事务反向加锁导致的循环等待。'},
       {at:'func runWithRetry(',to:'return lastErr',text:'当遇到 errDeadlock 时最多重试 maxAttempts 次；业务报错或成功则立即结束，耗尽次数返回最后一次错误。'},
       {at:'func main() {',to:'fmt.Println("重试后成功:", err == nil)',text:'打印加锁顺序和重试结果。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 orderedPair 与 runWithRetry，做到按 ID 升序加锁且对死锁异常最多重试 3 次。',
       '在操场运行校验输出。',
      ],
      expect:'有序加锁顺序：3 -> 9\n重试后成功: true',
     },
     code:`import java.util.function.IntFunction;

public class Main {
    static class DeadlockException extends RuntimeException {}

    static int[] orderedPair(int a, int b) {
        // TODO 1：返回按升序排列的 {min, max}
        return new int[]{a, b};
    }

    static boolean runWithRetry(int maxAttempts, IntFunction<Boolean> fn) {
        // TODO 2：最多尝试 maxAttempts 次，捕获 DeadlockException 时继续重试
        return false;
    }

    public static void main(String[] args) {
        int[] pair = orderedPair(9, 3);
        System.out.println("有序加锁顺序：" + pair[0] + " -> " + pair[1]);
        boolean ok = runWithRetry(3, attempt -> {
            if (attempt < 2) throw new DeadlockException();
            return true;
        });
        System.out.println("重试后成功: " + ok);
    }
}`,
     explain:[
      {at:'import java.util.function.IntFunction;',to:'static class DeadlockException extends RuntimeException {}',text:'定义死锁异常。'},
      {at:'static int[] orderedPair(int a, int b) {',to:'return false;',text:'TODO：实现资源排序和死锁重试模板。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("重试后成功: " + ok);',text:'验证排序结果和第 2 次重试成功。'},
     ],
     solution:{
      code:`import java.util.function.IntFunction;

public class Main {
    static class DeadlockException extends RuntimeException {}

    static int[] orderedPair(int a, int b) {
        return a <= b ? new int[]{a, b} : new int[]{b, a};
    }

    static boolean runWithRetry(int maxAttempts, IntFunction<Boolean> fn) {
        for (int i = 1; i <= maxAttempts; i++) {
            try {
                return fn.apply(i);
            } catch (DeadlockException e) {
                if (i == maxAttempts) throw e;
            }
        }
        return false;
    }

    public static void main(String[] args) {
        int[] pair = orderedPair(9, 3);
        System.out.println("有序加锁顺序：" + pair[0] + " -> " + pair[1]);
        boolean ok = runWithRetry(3, attempt -> {
            if (attempt < 2) throw new DeadlockException();
            return true;
        });
        System.out.println("重试后成功: " + ok);
    }
}`,
      explain:[
       {at:'import java.util.function.IntFunction;',to:'static class DeadlockException extends RuntimeException {}',text:'引入函数接口并定义死锁异常。'},
       {at:'static int[] orderedPair(int a, int b) {',to:'return a <= b ? new int[]{a, b} : new int[]{b, a};',text:'统一从小到大加锁，避免交叉成环。'},
       {at:'static boolean runWithRetry(',to:'return false;',text:'捕获 DeadlockException 进行有限次重试，超过上限才向上抛出。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("重试后成功: " + ok);',text:'运行验证有序顺序及重试逻辑。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '补全 ordered_pair 和 run_with_retry，在遇到 DeadlockError 时有限次重试。',
       '在操场运行校验结果。',
      ],
      expect:'有序加锁顺序： (3, 9)\n重试后成功： True',
     },
     code:`class DeadlockError(Exception):
    pass

def ordered_pair(a: int, b: int):
    # TODO 1：返回按升序排列的二元组 (min, max)
    return (a, b)

def run_with_retry(max_attempts: int, fn):
    # TODO 2：最多执行 max_attempts 次，仅捕获 DeadlockError 时重试
    return False

print("有序加锁顺序：", ordered_pair(9, 3))
print("重试后成功：", run_with_retry(3, lambda n: (_ for _ in ()).throw(DeadlockError()) if n < 2 else True))`,
     explain:[
      {at:'class DeadlockError(Exception):',to:'pass',text:'定义死锁异常。'},
      {at:'def ordered_pair(a: int, b: int):',to:'return False',text:'TODO：完成有序加锁与有限次死锁重试。'},
      {at:'print("有序加锁顺序："',to:'else True))',text:'测试排序函数和第 2 次重试后恢复正常。'},
     ],
     solution:{
      code:`class DeadlockError(Exception):
    pass

def ordered_pair(a: int, b: int):
    return (a, b) if a <= b else (b, a)

def run_with_retry(max_attempts: int, fn):
    for i in range(1, max_attempts + 1):
        try:
            return fn(i)
        except DeadlockError:
            if i == max_attempts:
                raise

print("有序加锁顺序：", ordered_pair(9, 3))
print("重试后成功：", run_with_retry(3, lambda n: (_ for _ in ()).throw(DeadlockError()) if n < 2 else True))`,
      explain:[
       {at:'class DeadlockError(Exception):',to:'pass',text:'定义死锁异常类。'},
       {at:'def ordered_pair(a: int, b: int):',to:'return (a, b) if a <= b else (b, a)',text:'按从小到大顺序返回资源 ID，避免不同事务加锁方向相反。'},
       {at:'def run_with_retry(',to:'raise',text:'捕获 DeadlockError 时最多重试 max_attempts 次，最后一次仍失败则抛出。'},
       {at:'print("有序加锁顺序："',to:'else True))',text:'运行验证加锁顺序与自动重试结果。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-mvcc-lock-1',
   q:'在 InnoDB 默认的可重复读（RR）级别下，事务 A 连续两次执行普通 SELECT，期间事务 B 修改并提交了该行，事务 A 第二次看到的是？',
   options:['事务 B 提交后的新值','与第一次一致的快照值','因为加了读锁而阻塞等待','抛出并发冲突错误并回滚'],
   why:['读到别的事务新提交的值是读已提交（RC）的表现。','','普通 SELECT 走 MVCC 快照读，不加行锁也不会阻塞。','快照读不会因其他事务提交而报错。'],
   answer:1,
   explain:'RR 级别下，事务在第一次一致性读时生成 ReadView 并复用至事务结束，因此两次快照读结果一致。',
   interview:'q-4e7895e6f2331baa',
  },
  {
   id:'db-mvcc-lock-2',
   q:'为什么 UPDATE 语句的 WHERE 条件列如果没有索引，在高并发下特别危险？',
   options:['MySQL 会直接拒绝执行并报错','扫描聚集索引锁住大量行与间隙','会导致事务自动降级为读未提交','数据库会把主键全部删掉重建'],
   why:['语法合法，MySQL 会执行全表扫描。','','隔离级别不会自动改变。','不会删除主键数据。'],
   answer:1,
   explain:'InnoDB 行锁加在索引记录上；无索引时走全表扫描，RR 级别下扫描经过的所有记录和间隙都会被上锁，近乎锁表。',
   interview:'q-38fbf93f4a3999f5',
  },
  {
   id:'db-mvcc-lock-3',
   type:'multi',
   q:'关于 InnoDB 各种锁的说法，哪些是正确的？（多选）',
   options:['间隙锁锁住记录之间的空隙防止插入','临键锁等于记录锁加上前面的间隙锁','意向锁是表级标记用来加速判断表锁冲突','普通 SELECT 默认也会在索引上加排他锁'],
   why:['','','','普通 SELECT 是快照读，不加锁；只有 FOR UPDATE 或写操作才加排他锁。'],
   answers:[0,1,2],
   explain:'间隙锁和临键锁共同防止当前读下的幻读，意向锁让表锁不必逐行扫描行锁状态。',
   interview:'q-eeb2b187b632bc0c',
  },
  {
   id:'db-mvcc-lock-4',
   type:'judge',
   q:'在 RC（读已提交）和 RR（可重复读）两种隔离级别下，InnoDB 生成 ReadView 的时机相同。',
   answer:false,
   explain:'RC 级别下每条普通 SELECT 语句都会重新生成一次 ReadView；RR 级别只在本事务第一次快照读时生成一次并复用。',
  },
  {
   id:'db-mvcc-lock-5',
   type:'fill',
   q:'查看 InnoDB 最近一次检测到的死锁详情（冲突的 SQL 与锁等待关系）的命令是 SHOW ENGINE INNODB ____;',
   accepted:['STATUS','status','STATUS\\G','status\\G'],
   explain:'SHOW ENGINE INNODB STATUS 输出里的 LATEST DETECTED DEADLOCK 区块能看到引发死锁的双方 SQL。',
  },
  {
   id:'db-mvcc-lock-6',
   q:'两个事务因为交叉锁住对方需要的行而发生死锁，InnoDB 检测到后会怎么处理？',
   options:['让两个事务无限期一直等待','回滚代价较小的那个事务','自动重启整个 MySQL 进程','把两个事务的结果合并提交'],
   why:['InnoDB 默认开启死锁检测，不会放任死锁无限卡住。','','不会重启数据库进程。','互相等待且未完成的事务无法合并提交。'],
   answer:1,
   explain:'InnoDB 发现等待成环后会主动选修改 undo 量较少的事务回滚（报错误码 1213），放行另一个继续。',
  },
  {
   id:'db-mvcc-lock-7',
   type:'judge',
   q:'如果批量转账时，所有事务都约定“按账户 ID 从小到大依次加锁”，就可以有效避免两条转账互相交叉成环引起的死锁。',
   answer:true,
   explain:'破坏死锁四个必要条件中的“环路等待”，是最经典也最有效的死锁预防手段。',
  },
  {
   id:'db-mvcc-lock-8',
   type:'code',
   q:'请编写一个对账号 (aID, bID) 转账并防范死锁的辅助函数：先确定一致的加锁顺序（小 ID 在前），并实现遇到死锁错误（ErrDeadlock）时最多重试 3 次的执行包装器。',
   code:`// TODO: 实现有序加锁辅助函数与死锁重试执行器`,
   reference:`func TransferSafe(ctx context.Context, db *sql.DB, fromID, toID int64, amt int64) error {
	first, second := fromID, toID
	if first > second {
		first, second = second, first
	}
	for attempt := 0; attempt < 3; attempt++ {
		err := execOrderedTx(ctx, db, first, second, fromID, toID, amt)
		if err == nil || !errors.Is(err, ErrDeadlock) {
			return err
		}
	}
	return ErrDeadlock
}`,
   references:{
    go:`func TransferSafe(ctx context.Context, db *sql.DB, fromID, toID int64, amt int64) error {
	first, second := fromID, toID
	if first > second {
		first, second = second, first
	}
	for attempt := 0; attempt < 3; attempt++ {
		err := execOrderedTx(ctx, db, first, second, fromID, toID, amt)
		if err == nil || !errors.Is(err, ErrDeadlock) {
			return err
		}
	}
	return ErrDeadlock
}`,
    java:`void transferSafe(long fromId, long toId, long amt) {
    long first = Math.min(fromId, toId);
    long second = Math.max(fromId, toId);
    for (int i = 0; i < 3; i++) {
        try {
            execOrderedTx(first, second, fromId, toId, amt);
            return;
        } catch (DeadlockLoserDataAccessException e) {
            if (i == 2) throw e;
        }
    }
}`,
    python:`def transfer_safe(from_id: int, to_id: int, amt: int):
    first, second = sorted((from_id, to_id))
    for attempt in range(3):
        try:
            return exec_ordered_tx(first, second, from_id, to_id, amt)
        except DeadlockError:
            if attempt == 2:
                raise`,
   },
   points:[
    '将 fromID 与 toID 排序以保证所有事务按相同顺序加锁',
    '使用最多 3 次循环重试包装事务执行',
    '只对死锁错误重试，成功或非死锁业务错误立即返回',
   ],
   explain:'固定资源加锁顺序消除交叉成环，有限次捕获 1213 错误重试兜底偶发锁冲突。',
  },
 ],
};
