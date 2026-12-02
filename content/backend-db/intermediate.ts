import type {AiLevel} from '../journey';

// MySQL 与关系型数据库 · 进阶（第 4–6 关）：复杂查询与窗口函数 → 代码接入与连接池 → 业务事务编程。
export const dbQuery:AiLevel={
 id:'db-query',
 title:'多表查询、聚合统计与窗口函数',
 summary:'JOIN 避坑、GROUP BY/HAVING、COUNT 差异以及每组 Top-N 窗口查询',
 lessons:[
  {
   title:'JOIN 连表与 LEFT JOIN 的经典陷阱',
   body:'数据拆分后，查订单带下单人名要用 JOIN：\nINNER JOIN（或直接写 JOIN）：只保留两边都匹配上的行；\nLEFT JOIN：保留左表所有行，右表没对上的列填 NULL。\n经典陷阱：LEFT JOIN orders o ON o.user_id = u.id WHERE o.status = \'paid\'。把右表过滤写在 WHERE 里，没下过单的用户（o.status 为 NULL）会被 WHERE 过滤掉，LEFT JOIN 瞬间退化成 INNER JOIN！要保留没下过单的用户，必须把条件写进 ON 里：AND o.status = \'paid\'。',
   code:`SELECT u.name, o.id AS order_id
FROM users u
LEFT JOIN orders o
  ON o.user_id = u.id AND o.status = 'paid'
ORDER BY u.id;`,
   explain:[
    {at:'SELECT u.name, o.id AS order_id',text:'查用户名和已支付订单号。'},
    {at:'FROM users u',text:'以 users 为左表（别名 u），确保所有用户都保留。'},
    {at:'LEFT JOIN orders o',to:'ON o.user_id = u.id AND o.status = \'paid\'',text:'把右表状态过滤放在 ON 里：没买过已支付订单的用户也会出现在结果里，order_id 为 NULL。'},
    {at:'ORDER BY u.id;',text:'按用户 ID 排序输出。'},
   ],
  },
  {
   title:'GROUP BY、HAVING 与 COUNT 的区别',
   body:'SQL 执行逻辑顺序大致是：FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT。\n所以 WHERE 在分组前过滤原始行（不能用聚合函数），HAVING 在分组后过滤分组结果。\nCOUNT 的区别：\nCOUNT(*) 和 COUNT(1) 都会统计所有行，MySQL InnoDB 对它们优化几乎相同，没有“COUNT(1) 比 COUNT(*) 快”这回事；\nCOUNT(列) 跳过该列为 NULL 的行；COUNT(DISTINCT 列) 去重且跳过 NULL。\n另外，InnoDB 因为 MVCC 要支持不同事务看到不同行数，不能直接存一个全局行数变量，大表 COUNT(*) 需要扫索引，高频展示总数应走缓存或汇总表。',
   code:`SELECT user_id, COUNT(*) AS paid_cnt, SUM(amount) AS total
FROM orders
WHERE status = 'paid'
GROUP BY user_id
HAVING SUM(amount) > 1000;`,
   explain:[
    {at:'SELECT user_id, COUNT(*) AS paid_cnt, SUM(amount) AS total',text:'统计每个用户的已支付订单数和总金额。'},
    {at:'FROM orders',text:'从订单表查。'},
    {at:'WHERE status = \'paid\'',text:'分组前过滤：只统计已支付的订单。'},
    {at:'GROUP BY user_id',text:'按用户分组聚合。'},
    {at:'HAVING SUM(amount) > 1000;',text:'分组后过滤：只保留总额大于 1000 的用户。'},
   ],
  },
  {
   title:'IN vs EXISTS：子查询怎么选不踩坑',
   body:'查“下过单的用户”有两种写法：\n一、WHERE id IN (SELECT user_id FROM orders)：先算子查询结果集再匹配。小心：如果子查询返回了 NULL，NOT IN (...) 会因为 NULL 比较全部返回 UNKNOWN 而结果为空！\n二、WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id)：对左表每行去子表探测是否存在匹配（能走索引），且 NOT EXISTS 不受 NULL 影响，表达“不存在某记录”时优先用 NOT EXISTS 或 LEFT JOIN ... IS NULL。',
  },
  {
   title:'窗口函数：不合并行算出排名与“每组前 N 条”',
   body:'GROUP BY 会把多行折叠成一行；窗口函数 函数() OVER (PARTITION BY 分组列 ORDER BY 排序列) 在保留原始明细行的同时，给每一行算排名或累计值：\nROW_NUMBER()：1, 2, 3（不并列）；\nRANK()：1, 1, 3（并列跳号）；\nDENSE_RANK()：1, 1, 2（并列不跳号）。\n写“每个用户最新的 2 笔订单”时，先用 ROW_NUMBER 按 user_id 分区按时间倒序编号，外层包一层 WHERE rn <= 2 即可，一次查询搞定全部用户。',
  },
  {
   title:'动手试试：SQL 实战统计与每组 Top-N',
   body:'在操场运行这份完整 SQL：对比 LEFT JOIN 过滤条件放在 ON 与 WHERE 的区别，并用 ROW_NUMBER() 取出每个用户最近 2 笔订单。',
   practice:{
    steps:[
     '点击「在操场运行」直接执行 SQL。',
     '把第一条查询里 ON 后面的 AND o.status = \'paid\' 移到 WHERE 里，对比少掉了哪个用户。',
    ],
    expect:'Tom 2 笔订单，Amy 1 笔，Bob 0 笔（仍保留）',
   },
   code:`CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(30));
CREATE TABLE orders (id INT PRIMARY KEY, user_id INT, amount INT, status VARCHAR(20));
INSERT INTO users VALUES (1, 'Tom'), (2, 'Amy'), (3, 'Bob');
INSERT INTO orders VALUES
    (10, 1, 300, 'paid'), (11, 1, 500, 'paid'), (12, 1, 900, 'paid'),
    (13, 2, 200, 'paid'), (14, 3, 400, 'unpaid');

SELECT u.name, COUNT(o.id) AS paid_orders
FROM users u
LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'paid'
GROUP BY u.id, u.name
ORDER BY u.id;

SELECT user_id, id, amount FROM (
    SELECT user_id, id, amount,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY id DESC) AS rn
    FROM orders
    WHERE status = 'paid'
) t
WHERE rn <= 2
ORDER BY user_id, id DESC;`,
   explain:[
    {at:'CREATE TABLE users',to:"(13, 2, 200, 'paid'), (14, 3, 400, 'unpaid');",text:'初始化用户和订单测试数据：Bob 只有一笔未支付订单。'},
    {at:'SELECT u.name, COUNT(o.id) AS paid_orders',to:'ORDER BY u.id;',text:'LEFT JOIN 把 status 过滤写在 ON 里，并用 COUNT(o.id) 跳过 NULL，Bob 的已支付数为 0 仍会展示。'},
    {at:'SELECT user_id, id, amount FROM (',to:'ORDER BY user_id, id DESC;',text:'用窗口函数为每个用户的已支付订单按 id 倒序编号，外层取 rn <= 2。'},
   ],
  },
  {
   title:'自己动手写：统计消费前 2 名与每类销量第 1',
   body:'补全下面的 SQL：统计每个部门薪资最高的前 2 名员工（同薪并列都保留），返回 dept_id, emp_name, salary。',
   practice:{
    steps:[
     '用 DENSE_RANK() OVER (PARTITION BY ... ORDER BY ...) 计算部门内薪资名次。',
     '外层筛选 rk <= 2 后在操场运行校验结果。',
    ],
    expect:'部门 1：Alice(9000), Bob(8000), Cara(8000)\n部门 2：Dan(7000)',
   },
   code:`CREATE TABLE emp (id INT PRIMARY KEY, dept_id INT, name VARCHAR(30), salary INT);
INSERT INTO emp VALUES
    (1, 1, 'Alice', 9000), (2, 1, 'Bob', 8000),
    (3, 1, 'Cara', 8000), (4, 1, 'Eve', 6000), (5, 2, 'Dan', 7000);

-- TODO：查出每个部门薪资前 2 名（同薪并列不跳号都保留）
SELECT dept_id, name, salary
FROM (
    SELECT dept_id, name, salary,
           ... AS rk
    FROM emp
) t
WHERE ...
ORDER BY dept_id, salary DESC, name;`,
   explain:[
    {at:'CREATE TABLE emp',to:"(5, 2, 'Dan', 7000);",text:'准备 5 名员工测试数据，1 号部门 Bob 和 Cara 并列 8000。'},
    {at:'SELECT dept_id, name, salary',to:'ORDER BY dept_id, salary DESC, name;',text:'在子查询中用窗口函数算出名次 rk，外层取前 2 名。'},
   ],
   solution:{
    code:`SELECT dept_id, name, salary
FROM (
    SELECT dept_id, name, salary,
           DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rk
    FROM emp
) t
WHERE rk <= 2
ORDER BY dept_id, salary DESC, name;`,
    explain:[
     {at:'SELECT dept_id, name, salary',to:'SELECT dept_id, name, salary,',text:'外层只取部门、姓名和薪资。'},
     {at:'DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rk',to:') t',text:'按部门分区、按薪资降序用 DENSE_RANK 排名，同分并列都排第 2。'},
     {at:'WHERE rk <= 2',to:'ORDER BY dept_id, salary DESC, name;',text:'外层过滤出前 2 名，并稳定排序。'},
    ],
   },
  },
 ],
 quiz:[
  {
   id:'db-query-1',
   q:'SELECT u.name FROM users u LEFT JOIN orders o ON u.id = o.user_id WHERE o.status = \'paid\' 的实际效果是？',
   options:['保留所有未下单的用户','等价于内连接查有单用户','自动过滤重复的用户名','查询报错因为缺 GROUP BY'],
   why:['没有订单的用户 o.status 是 NULL，会被 WHERE o.status = \'paid\' 过滤掉。','','不会自动去重，需要 DISTINCT。','这里没有用聚合函数，不需要 GROUP BY。'],
   answer:1,
   explain:'把右表的等值过滤条件放在 WHERE 里会过滤掉未匹配的 NULL 行，导致左连接退化为内连接。',
   interview:'q-e5b8e628fbdb3be0',
  },
  {
   id:'db-query-2',
   q:'要把“平均订单金额超过 500 元的用户”筛选出来，条件 AVG(amount) > 500 应该写在？',
   options:['WHERE 子句中','HAVING 子句中','ON 连接条件中','ORDER BY 子句中'],
   why:['WHERE 在分组前逐行过滤，不能使用聚合函数。','','ON 用于连接两张表时的条件匹配。','ORDER BY 只排序不负责过滤分组。'],
   answer:1,
   explain:'针对 GROUP BY 分组后聚合结果的过滤条件，必须写在 HAVING 中。',
  },
  {
   id:'db-query-3',
   type:'multi',
   q:'表中有 6 行，其中 2 行的 phone 列为 NULL，id 为非空主键。哪些表达式返回 6？（多选）',
   options:['COUNT(*)','COUNT(1)','COUNT(id)','COUNT(phone)'],
   why:['','','','COUNT(列名) 不统计 NULL 值，因此 COUNT(phone) 返回 4。'],
   answers:[0,1,2],
   explain:'COUNT(*)、COUNT(1) 和非空列 COUNT(id) 都会统计全部 6 行；COUNT(phone) 会跳过 2 个 NULL。',
   interview:'q-748dcff591550a41',
  },
  {
   id:'db-query-4',
   type:'judge',
   q:'当子查询返回的结果集里包含 NULL 值时，外层写 WHERE id NOT IN (SELECT ...) 可能导致一条结果都查不出来。',
   answer:true,
   explain:'x NOT IN (1, NULL) 等价于 x != 1 AND x != NULL，后者永远为 UNKNOWN，导致整行不满足条件。应改用 NOT EXISTS 或保证子查询非空。',
  },
  {
   id:'db-query-5',
   type:'fill',
   q:'三个分数 98、98、90 用窗口函数排序，要求得到 1、1、2（并列且不跳号），应使用 ____() 函数。',
   accepted:['DENSE_RANK','dense_rank'],
   explain:'ROW_NUMBER 得到 1、2、3；RANK 得到 1、1、3；DENSE_RANK 得到 1、1、2。',
  },
  {
   id:'db-query-6',
   q:'想查“从未下过单的用户”，下面哪种写法最不易受 NULL 值干扰且通常能走索引？',
   options:['WHERE id NOT IN (orders.user_id)','LEFT JOIN orders 再判 o.id IS NULL','CROSS JOIN orders 再分组','HAVING COUNT(*) < 1'],
   why:['如果 orders.user_id 允许为 NULL，NOT IN 会返回空集。','','笛卡尔积会把数据放大 N×M 倍，性能极差。','内连接后根本没有 0 笔订单的用户，HAVING 过滤不到。'],
   answer:1,
   explain:'LEFT JOIN ... WHERE 右表主键 IS NULL 或 NOT EXISTS 是查“不存在关联记录”的标准稳妥写法。',
  },
  {
   id:'db-query-7',
   type:'judge',
   q:'在 InnoDB 中，COUNT(1) 因为不需要读取任何字段，所以在所有情况下都比 COUNT(*) 快得多。',
   answer:false,
   explain:'MySQL 官方文档明确指出 InnoDB 对 COUNT(*) 和 COUNT(1) 的处理方式相同，没有性能差异。',
  },
  {
   id:'db-query-8',
   type:'code',
   q:'表结构：orders(id, user_id, amount, status)。请用窗口函数写出 SQL：查出每个用户已支付（status = \'paid\'）订单中金额最高的前 2 笔订单（同金额按 id 小的优先，每组最多 2 条），返回 user_id, id, amount。',
   code:`-- TODO: 每个用户已支付金额最高的前 2 笔订单
SELECT user_id, id, amount
FROM (
    ...
) t
WHERE ...`,
   reference:`SELECT user_id, id, amount
FROM (
    SELECT user_id, id, amount,
           ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY amount DESC, id ASC) AS rn
    FROM orders
    WHERE status = 'paid'
) t
WHERE rn <= 2
ORDER BY user_id, rn;`,
   points:[
    '内层 WHERE status = \'paid\' 过滤已支付订单',
    '使用 ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY amount DESC, id ASC)',
    '外层过滤 rn <= 2',
   ],
   explain:'“每组前 N 条”固定套路：内层分区排序编号 + 外层过滤 rn <= N。',
  },
 ],
};

export const dbAppAccess:AiLevel={
 id:'db-app-access',
 title:'代码接入数据库：驱动、参数化与连接池',
 summary:'选对语言驱动、参数化防 SQL 注入、连接池参数与消灭 N+1 查询',
 lessons:[
  {
   title:'从命令行走进业务代码：驱动、连接池与 SQL 注入',
   body:'终端里敲 SQL 是探索，后端真正干活是代码连库。\n三个上线前必须搞清的问题：\n一、不要每次请求都新建 TCP+认证连接（一次建连几十毫秒），要用连接池（Pool）复用连接；\n二、绝对不能用字符串拼接用户输入到 SQL 里（比如 "... WHERE name = \'" + input + "\'"），必须用占位符参数化（? 或 $1）；\n三、查完多行结果集（Rows / ResultSet / Cursor）一定要及时关闭，否则连接池很快耗尽，整个接口卡死。',
  },
  {
   title:'连接池核心参数：别随手抄个 1000',
   body:'常见误区是把最大连接数设成 500、1000，结果把数据库上下文切换打爆。其实一个几十核的数据库，并发活跃查询连接往往几十个性能就到顶了。\n核心参数四件套：\n一、MaxOpenConns / maximumPoolSize：最大连接数（一般从 20–50 起步压测）；\n二、MaxIdleConns / minimumIdle：空闲连接数，避免突发流量频繁新建；\n三、ConnMaxLifetime / maxLifetime：连接最大存活时间，必须小于数据库的 wait_timeout，防止拿到被服务端悄悄断开的死连接；\n四、一定要带 Context/Statement 超时，防止慢 SQL 长时间占着连接不放。',
  },
  {
   title:'ORM 还是原生 SQL？以及必考的 N+1 查询问题',
   body:'ORM（GORM、JPA/Hibernate、SQLAlchemy）能省掉大量手写结构体映射，但不能不懂底层 SQL。\n经典事故是 N+1 查询：先用 1 条 SQL 查出 50 个订单，然后在 for 循环里逐个查每个订单的用户名（又发了 50 条 SQL），接口耗时翻几十倍！\n解决办法：\n一、改成一条 JOIN 查询，或先把 50 个 user_id 收集起来用 WHERE id IN (...) 一次查回再在内存用 Map 组装（2 条 SQL 解决）；\n二、在 ORM 里显式开启 Preload / JOIN FETCH，并在测试环境打开 SQL 日志统计每次请求发了多少条 SQL。',
  },
  {
   title:'实战写代码：用参数化 SQL 实现 OrderRepo',
   body:'按顶部选择的后端语言（Go / Java / Python），观察如何配置连接、安全参数化查询与插入，并防止 N+1 与连接泄漏。',
   variants:{
    go:{
     body:'Go 标准库 database/sql 本身就是连接池，具体数据库只需要导入对应驱动（如 go-sql-driver/mysql）。注意 *sql.Rows 用完必须 defer rows.Close()，传参用 ? 占位符。',
     code:`package repo

import (
	"context"
	"database/sql"
	"time"
)

func NewPool(dsn string) (*sql.DB, error) {
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(30)
	db.SetMaxIdleConns(10)
	db.SetConnMaxLifetime(30 * time.Minute)
	return db, nil
}`,
     explain:[
      {at:'package repo',to:'"time"',text:'导入 Go 标准库 database/sql，自带连接池管理。'},
      {at:'func NewPool(dsn string) (*sql.DB, error) {',to:'db, err := sql.Open("mysql", dsn)',text:'sql.Open 初始化连接池句柄，不会立刻建连。'},
      {at:'if err != nil {',to:'return nil, err',text:'DSN 格式错误时直接返回。'},
      {at:'db.SetMaxOpenConns(30)',to:'db.SetConnMaxLifetime(30 * time.Minute)',text:'配置最大连接数、空闲连接数与连接最大存活时间，防止连接泄漏和超时断连。'},
      {at:'return db, nil',text:'返回共享的 *sql.DB 连接池供全局复用。'},
     ],
    },
    java:{
     body:'Java / Spring Boot 默认使用 HikariCP 连接池。写底层或原生查询时，PreparedStatement 或 JdbcTemplate 的 ? 占位符会通过预编译协议把 SQL 与参数隔离，彻底防注入。',
     code:`import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import javax.sql.DataSource;

public class DbPool {
    public static DataSource create(String jdbcUrl, String user, String pass) {
        HikariConfig cfg = new HikariConfig();
        cfg.setJdbcUrl(jdbcUrl);
        cfg.setUsername(user);
        cfg.setPassword(pass);
        cfg.setMaximumPoolSize(30);
        cfg.setMinimumIdle(10);
        cfg.setMaxLifetime(1_800_000L);
        return new HikariDataSource(cfg);
    }
}`,
     explain:[
      {at:'import com.zaxxer.hikari.HikariConfig;',to:'import javax.sql.DataSource;',text:'引入高性能连接池 HikariCP 与标准 DataSource 接口。'},
      {at:'public class DbPool {',to:'public static DataSource create(',text:'封装创建数据源的方法。'},
      {at:'HikariConfig cfg = new HikariConfig();',to:'cfg.setPassword(pass);',text:'设置 JDBC 连接地址与账号密码。'},
      {at:'cfg.setMaximumPoolSize(30);',to:'cfg.setMaxLifetime(1_800_000L);',text:'配置最大连接 30、最小空闲 10、最长存活 30 分钟（须小于 MySQL wait_timeout）。'},
      {at:'return new HikariDataSource(cfg);',text:'构造并返回线程安全的连接池实例。'},
     ],
    },
    python:{
     body:'Python 连接 MySQL 常用 PyMySQL 或 SQLAlchemy 连接池（QueuePool）。使用 cursor.execute(sql, (param1, param2)) 传参元组，驱动会自动安全转义与参数化。',
     code:`from sqlalchemy import create_engine

def create_pool(url: str):
    engine = create_engine(
        url,
        pool_size=10,
        max_overflow=20,
        pool_recycle=1800,
        pool_pre_ping=True,
    )
    return engine`,
     explain:[
      {at:'from sqlalchemy import create_engine',text:'使用 SQLAlchemy 创建带内置连接池的引擎。'},
      {at:'def create_pool(url: str):',text:'传入形如 mysql+pymysql://user:pass@host/shop 的连接串。'},
      {at:'engine = create_engine(',to:'pool_size=10,',text:'常驻保持 10 条空闲连接。'},
      {at:'max_overflow=20,',to:'pool_recycle=1800,',text:'高峰最多再多开 20 条（总计 30），30 分钟回收重建。'},
      {at:'pool_pre_ping=True,',to:'return engine',text:'借出连接前发轻探针，自动剔除已被服务端断开的死连接。'},
     ],
    },
   },
  },
  {
   title:'自己动手写：安全查询与批量消除 N+1（可运行）',
   body:'用内置 SQLite 补全下面“按用户查订单”和“批量加载用户信息避免 N+1”的代码，确保全程参数化查询、无连接或游标泄漏。',
   variants:{
    go:{
     practice:{
      steps:[
       '本卡片骨架用标准库或伪驱动演示结构，点「在操场打开骨架代码」或对照参考答案完成 TODO。',
       '注意把 userIDs 拼占位符后再传参数切片，不能直接字符串拼接 user_name。',
      ],
      expect:'订单归属：101->Tom, 102->Amy',
     },
     code:`package main

import "fmt"

type Order struct {
	ID     int
	UserID int
}

// 模拟数据库：批量查用户 Map，避免在订单循环里逐个查库（N+1）
func batchFindUsers(dbUsers map[int]string, ids []int) map[int]string {
	out := make(map[int]string, len(ids))
	// TODO：遍历 ids，从 dbUsers 中查出存在的用户写入 out
	return out
}

func main() {
	dbUsers := map[int]string{1: "Tom", 2: "Amy"}
	orders := []Order{{ID: 101, UserID: 1}, {ID: 102, UserID: 2}}
	ids := make([]int, 0, len(orders))
	for _, o := range orders {
		ids = append(ids, o.UserID)
	}
	userMap := batchFindUsers(dbUsers, ids)
	for _, o := range orders {
		fmt.Printf("%d->%s ", o.ID, userMap[o.UserID])
	}
}`,
     explain:[
      {at:'package main',to:'import "fmt"',text:'导入标准输出包。'},
      {at:'type Order struct {',to:'UserID int',text:'订单结构体只存关联的 UserID。'},
      {at:'func batchFindUsers(',to:'return out',text:'TODO：模拟一次 IN (...) 批量查出所有关联用户。'},
      {at:'func main() {',to:'userMap := batchFindUsers(dbUsers, ids)',text:'收集订单里涉及的全部 UserID，一次批量查询而非循环单查。'},
      {at:'for _, o := range orders {',to:'fmt.Printf("%d->%s ", o.ID, userMap[o.UserID])',text:'在内存用 O(1) 哈希表组装结果并打印。'},
     ],
     solution:{
      code:`package main

import "fmt"

type Order struct {
	ID     int
	UserID int
}

func batchFindUsers(dbUsers map[int]string, ids []int) map[int]string {
	out := make(map[int]string, len(ids))
	for _, id := range ids {
		if name, ok := dbUsers[id]; ok {
			out[id] = name
		}
	}
	return out
}

func main() {
	dbUsers := map[int]string{1: "Tom", 2: "Amy"}
	orders := []Order{{ID: 101, UserID: 1}, {ID: 102, UserID: 2}}
	ids := make([]int, 0, len(orders))
	for _, o := range orders {
		ids = append(ids, o.UserID)
	}
	userMap := batchFindUsers(dbUsers, ids)
	for _, o := range orders {
		fmt.Printf("%d->%s ", o.ID, userMap[o.UserID])
	}
}`,
      explain:[
       {at:'package main',to:'import "fmt"',text:'导入标准输出包。'},
       {at:'type Order struct {',to:'UserID int',text:'定义订单结构体。'},
       {at:'func batchFindUsers(',to:'out := make(map[int]string, len(ids))',text:'初始化结果映射。'},
       {at:'for _, id := range ids {',to:'out[id] = name',text:'批量匹配出存在的用户，真实场景对应一条 SELECT id, name FROM users WHERE id IN (?,...)。'},
       {at:'return out',text:'返回用户字典。'},
       {at:'func main() {',to:'fmt.Printf("%d->%s ", o.ID, userMap[o.UserID])',text:'先收集 ID 批量查询，再在内存拼接展示，把 N+1 条 SQL 降为 2 条。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 batchFindUsers，把 N+1 次查库合并为一次批量读取并组装 Map。',
       '在操场运行确认输出正确。',
      ],
      expect:'101->Tom 102->Amy',
     },
     code:`import java.util.*;

public class Main {
    record Order(int id, int userId) {}

    static Map<Integer, String> batchFindUsers(Map<Integer, String> dbUsers, List<Integer> ids) {
        Map<Integer, String> out = new HashMap<>();
        // TODO：遍历 ids，将 dbUsers 中命中的用户写入 out
        return out;
    }

    public static void main(String[] args) {
        Map<Integer, String> dbUsers = Map.of(1, "Tom", 2, "Amy");
        List<Order> orders = List.of(new Order(101, 1), new Order(102, 2));
        List<Integer> ids = orders.stream().map(Order::userId).toList();
        Map<Integer, String> userMap = batchFindUsers(dbUsers, ids);
        for (Order o : orders) {
            System.out.print(o.id() + "->" + userMap.get(o.userId()) + " ");
        }
    }
}`,
     explain:[
      {at:'import java.util.*;',text:'引入集合工具类。'},
      {at:'public class Main {',to:'record Order(int id, int userId) {}',text:'用 record 定义不可变订单对象。'},
      {at:'static Map<Integer, String> batchFindUsers(',to:'return out;',text:'TODO：批量获取用户映射，消除循环查库。'},
      {at:'public static void main(String[] args) {',to:'System.out.print(o.id() + "->" + userMap.get(o.userId()) + " ");',text:'提取所有 userId 批量查询后在内存关联展示。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    record Order(int id, int userId) {}

    static Map<Integer, String> batchFindUsers(Map<Integer, String> dbUsers, List<Integer> ids) {
        Map<Integer, String> out = new HashMap<>();
        for (Integer id : ids) {
            if (dbUsers.containsKey(id)) {
                out.put(id, dbUsers.get(id));
            }
        }
        return out;
    }

    public static void main(String[] args) {
        Map<Integer, String> dbUsers = Map.of(1, "Tom", 2, "Amy");
        List<Order> orders = List.of(new Order(101, 1), new Order(102, 2));
        List<Integer> ids = orders.stream().map(Order::userId).toList();
        Map<Integer, String> userMap = batchFindUsers(dbUsers, ids);
        for (Order o : orders) {
            System.out.print(o.id() + "->" + userMap.get(o.userId()) + " ");
        }
    }
}`,
      explain:[
       {at:'import java.util.*;',text:'引入集合工具。'},
       {at:'public class Main {',to:'record Order(int id, int userId) {}',text:'定义订单记录。'},
       {at:'static Map<Integer, String> batchFindUsers(',to:'out.put(id, dbUsers.get(id));',text:'一次收集全部关联用户，真实 SQL 对应 WHERE id IN (...)。'},
       {at:'return out;',text:'返回结果映射。'},
       {at:'public static void main(String[] args) {',to:'System.out.print(o.id() + "->" + userMap.get(o.userId()) + " ");',text:'内存 O(1) 组装展示，彻底避免 N+1 查询。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '用 Python 自带 sqlite3 补全下面两个函数：注意参数化占位符 ?，并用 IN (...) 一次查出所有用户以消灭 N+1。',
       '在操场直接运行验证结果。',
      ],
      expect:'[(101, \'Tom\', 300), (102, \'Amy\', 500)]',
     },
     code:`import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE users (id INT PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INT PRIMARY KEY, user_id INT, amount INT);
INSERT INTO users VALUES (1, 'Tom'), (2, 'Amy');
INSERT INTO orders VALUES (101, 1, 300), (102, 2, 500);
""")

def list_orders_with_user(min_amount: int):
    # TODO 1：用参数化 SQL 查出 amount >= min_amount 的订单 (id, user_id, amount)
    orders = []
    # TODO 2：提取 user_id 列表，用一条 IN (?,...) SQL 批量查出用户字典 {id: name}
    users = {}
    return [(oid, users.get(uid), amt) for oid, uid, amt in orders]

print(list_orders_with_user(200))`,
     explain:[
      {at:'import sqlite3',to:'""")',text:'准备内存数据库并插入用户与订单测试数据。'},
      {at:'def list_orders_with_user(min_amount: int):',to:'return [(oid, users.get(uid), amt) for oid, uid, amt in orders]',text:'TODO：先参数化查订单，再批量查用户并在内存拼接，消灭 N+1。'},
      {at:'print(list_orders_with_user(200))',text:'调用并验证最终输出结果。'},
     ],
     solution:{
      code:`import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE users (id INT PRIMARY KEY, name TEXT);
CREATE TABLE orders (id INT PRIMARY KEY, user_id INT, amount INT);
INSERT INTO users VALUES (1, 'Tom'), (2, 'Amy');
INSERT INTO orders VALUES (101, 1, 300), (102, 2, 500);
""")

def list_orders_with_user(min_amount: int):
    orders = db.execute(
        "SELECT id, user_id, amount FROM orders WHERE amount >= ? ORDER BY id",
        (min_amount,),
    ).fetchall()
    if not orders:
        return []
    uids = list({uid for _, uid, _ in orders})
    marks = ",".join("?" for _ in uids)
    users = dict(db.execute(f"SELECT id, name FROM users WHERE id IN ({marks})", uids).fetchall())
    return [(oid, users.get(uid), amt) for oid, uid, amt in orders]

print(list_orders_with_user(200))`,
      explain:[
       {at:'import sqlite3',to:'""")',text:'准备内存库并插入初始测试数据。'},
       {at:'def list_orders_with_user(min_amount: int):',to:').fetchall()',text:'使用 ? 占位符参数化传入 min_amount，杜绝 SQL 注入。'},
       {at:'if not orders:',to:'return []',text:'订单为空时提前返回，避免拼接出空的 IN () 语法错误。'},
       {at:'uids = list({uid for _, uid, _ in orders})',to:'marks = ",".join("?" for _ in uids)',text:'去重收集所有 user_id，并为每个参数生成安全占位符 ?。'},
       {at:'users = dict(db.execute(',text:'一条 IN 查询拿回所有用户并转成 {id: name} 字典。'},
       {at:'return [(oid, users.get(uid), amt) for oid, uid, amt in orders]',text:'在内存完成数据组装，总共只执行 2 条 SQL。'},
       {at:'print(list_orders_with_user(200))',text:'打印结果校验正确。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-app-access-1',
   q:'在代码中执行 SELECT * FROM users WHERE name = ? 并单独传入参数，能防止 SQL 注入的核心原因是？',
   options:['驱动会自动删除危险字母','SQL 结构与参数分开发送','参数会被直接压缩成二进制','数据库会跳过权限检查'],
   why:['驱逐关键字的过滤容易被大小写或编码绕过。','','压缩并不会改变参数是否被解析为 SQL 语法。','参数化不改变数据库的账号权限检查。'],
   answer:1,
   explain:'预编译/参数化查询让数据库先把 SQL 语法树固定下来，传入的参数只会被当作纯字面量值，绝不会改变语法结构。',
  },
  {
   id:'db-app-access-2',
   q:'列表页查出 50 篇文章后，在循环里对每篇文章单独 SELECT author FROM users WHERE id=?，这属于哪种性能反模式？',
   options:['深分页回表问题','N+1 查询问题','幻读与锁等待问题','两阶段提交阻塞问题'],
   why:['深分页是 OFFSET 过大导致扫描丢弃大量行。','','这里没有开复杂事务锁或写操作。','两阶段提交发生在 redo/binlog 刷盘阶段。'],
   answer:1,
   explain:'1 次主查询 + N 次循环子查询就是典型的 N+1 问题，应改为 JOIN 或 IN 批量查询。',
  },
  {
   id:'db-app-access-3',
   type:'multi',
   q:'在线上配置数据库连接池时，哪些做法是合理的？（多选）',
   options:['将 MaxLifetime 设小于 wait_timeout','对查询传入超时控制 Context','直接把最大连接数设成 5000','使用完结果集 Rows 后立即关闭'],
   why:['','','连接数过大只会造成数据库大量线程上下文切换和内存耗尽。',''],
   answers:[0,1,3],
   explain:'合理控制连接数上限、让连接寿命小于服务端超时、及时关闭结果集并配合超时控制，连接池才稳。',
  },
  {
   id:'db-app-access-4',
   type:'judge',
   q:'使用 LIKE 模糊查询时，用字符串拼接 "%" + keyword + "%" 再整体作为参数传给 ? 占位符，是安全的。',
   answer:true,
   explain:'通配符和关键字作为一个整体通过占位符绑定传递，依然只会被视为字面量字符串（若需转义 %/_ 字面符则另做转义）。',
  },
  {
   id:'db-app-access-5',
   type:'fill',
   q:'在 Go 的 database/sql 中，查询多行得到的 *sql.Rows 必须调用 ____() 释放，否则连接会泄漏直至耗尽连接池。',
   accepted:['Close','close','Close()'],
   explain:'拿到 *sql.Rows 后立刻写 defer rows.Close() 是防连接泄漏的标准习惯。',
  },
  {
   id:'db-app-access-6',
   q:'早上第一波请求偶尔报错 invalid connection（连接已断开），最常见的配置缺失是？',
   options:['未给主键开启自增属性','连接寿命超服务端超时','字符集未选用 utf8mb4','表上未建复合联合索引'],
   why:['自增主键与连接空闲断开无关。','','字符集错误报编码异常而非断连。','缺索引只会查询慢，不会断开已有连接。'],
   answer:1,
   explain:'MySQL 默认 wait_timeout（如 8 小时）会清理空闲连接；池中 ConnMaxLifetime 须小于它或开启健康探测。',
  },
  {
   id:'db-app-access-7',
   type:'judge',
   q:'在连接池最大连接数只有 20 的情况下，即使代码忘记关闭查询返回的 Rows，连接池也会自动在函数返回时立即回收连接。',
   answer:false,
   explain:'未关闭的 Rows 会一直占着底层连接直到 GC 甚至永久不释放，极易瞬间拖垮整个服务。',
  },
  {
   id:'db-app-access-8',
   type:'code',
   q:'请写一个函数，接收用户 ID 列表 ids，安全地构造参数化 IN 查询所需的占位符并返回去重后的有效用户映射（防 SQL 注入且处理 ids 为空的情况）。',
   code:`// TODO: 请实现按 ids 批量查询用户的安全逻辑`,
   reference:`func FindUsersByIDs(db *sql.DB, ids []int64) (map[int64]string, error) {
	res := make(map[int64]string)
	if len(ids) == 0 {
		return res, nil
	}
	marks := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		marks[i] = "?"
		args[i] = id
	}
	q := "SELECT id, name FROM users WHERE id IN (" + strings.Join(marks, ",") + ")"
	rows, err := db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var name string
		if err := rows.Scan(&id, &name); err != nil {
			return nil, err
		}
		res[id] = name
	}
	return res, rows.Err()
}`,
   references:{
    go:`func FindUsersByIDs(db *sql.DB, ids []int64) (map[int64]string, error) {
	res := make(map[int64]string)
	if len(ids) == 0 {
		return res, nil
	}
	marks := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		marks[i] = "?"
		args[i] = id
	}
	q := "SELECT id, name FROM users WHERE id IN (" + strings.Join(marks, ",") + ")"
	rows, err := db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var name string
		if err := rows.Scan(&id, &name); err != nil {
			return nil, err
		}
		res[id] = name
	}
	return res, rows.Err()
}`,
    java:`Map<Long, String> findUsersByIds(JdbcTemplate jdbc, List<Long> ids) {
    Map<Long, String> res = new HashMap<>();
    if (ids == null || ids.isEmpty()) {
        return res;
    }
    String marks = ids.stream().map(x -> "?").collect(Collectors.joining(","));
    String sql = "SELECT id, name FROM users WHERE id IN (" + marks + ")";
    jdbc.query(sql, rs -> {
        res.put(rs.getLong("id"), rs.getString("name"));
    }, ids.toArray());
    return res;
}`,
    python:`def find_users_by_ids(conn, ids: list[int]) -> dict[int, str]:
    if not ids:
        return {}
    marks = ",".join(["?"] * len(ids))
    sql = f"SELECT id, name FROM users WHERE id IN ({marks})"
    cur = conn.cursor()
    try:
        rows = cur.execute(sql, tuple(ids)).fetchall()
        return {row[0]: row[1] for row in rows}
    finally:
        cur.close()`,
   },
   points:[
    '处理 ids 为空列表直接返回空集合，避免 IN () 语法报错',
    '动态生成 ? 占位符并通过参数绑定传值，不能直接拼接 ID 字符串',
    '遍历结果集并确保关闭 Rows/Cursor（含错误检查）',
   ],
   explain:'批量查询消除 N+1 的核心：判空 + 占位符绑定 + 及时关闭结果集。',
  },
 ],
};

export const dbTxCode:AiLevel={
 id:'db-tx-code',
 title:'业务事务编程：转账、扣库存与幂等防重',
 summary:'事务边界原则、代码里自动回滚、悲观锁 vs 乐观锁、唯一索引防重',
 lessons:[
  {
   title:'ACID 与业务事务的一条铁律：事务里别做网络调用',
   body:'事务保证原子性（A）、一致性（C）、隔离性（I）、持久性（D）。\n写业务代码时最致命的坑，是把发短信、调第三方支付 HTTP 接口塞进数据库事务里！网络调用动辄几百毫秒甚至超时几秒，数据库行锁和连接池连接会被一直占着，瞬间拖垮全库。\n正确做法：先做外部校验或预操作，只把“需要一起成功/回滚的几条本地 SQL”放进最短的事务里；通知下游放到事务提交之后再发（或写本地消息表）。',
  },
  {
   title:'高并发扣库存：悲观锁 vs 乐观锁 vs 条件更新',
   body:'假设要保证商品库存不扣成负数，代码里有三种做法：\n一、悲观锁（SELECT stock FROM goods WHERE id=? FOR UPDATE）：先锁住行再判断并更新，适合冲突极高的热点争抢，但吞吐低；\n二、乐观锁（版本号 version）：UPDATE goods SET stock=stock-1, version=version+1 WHERE id=? AND version=? AND stock>=1，冲突少时性能好，失败由代码决定是否重试；\n三、直接条件更新（最常用）：UPDATE goods SET stock=stock-1 WHERE id=? AND stock>=1，然后检查 RowsAffected == 1，一行锁都不提前占，简单又快。',
  },
  {
   title:'幂等防重：为什么“先 SELECT 再 INSERT”必出事故',
   body:'用户连续点击两次“提交订单”或网络超时重发时，不能创建两笔订单。\n如果你写：if 订单不存在 { INSERT 订单 }，两个并发请求会同时查到“不存在”，然后双双插入成功！\n正确做法：在表上建唯一索引（如 UNIQUE(request_id) 或 UNIQUE(user_id, biz_no)），代码直接 INSERT，捕获唯一索引冲突错误并按“已处理”优雅返回，或使用 INSERT IGNORE / ON DUPLICATE KEY UPDATE。',
  },
  {
   title:'事务模板怎么写才不会忘掉 Rollback',
   body:'手动写 Begin / Commit / Rollback 最怕中途某个 return 或 panic 忘了 Rollback，导致事务一直挂着占锁。',
   variants:{
    go:{
     body:'Go 的惯用模板是 BeginTx 后立刻写 defer tx.Rollback()：如果后面顺利走到了 tx.Commit()，再执行 Rollback 驱动会安全忽略；如果中途任何一步提前 return err，defer 会自动帮你回滚。',
     code:`func withTx(ctx context.Context, db *sql.DB, fn func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}`,
     explain:[
      {at:'func withTx(',to:'tx, err := db.BeginTx(ctx, nil)',text:'传入带超时的 ctx 开启事务。'},
      {at:'if err != nil {',to:'return err',text:'开启失败直接返回。'},
      {at:'defer tx.Rollback()',text:'关键保险：函数退出时若尚未 Commit，自动回滚释放锁。'},
      {at:'if err := fn(tx); err != nil {',to:'return err',text:'执行业务回调，返回错误时自动触发上面的 defer 回滚。'},
      {at:'return tx.Commit()',text:'全部成功才提交事务。'},
     ],
    },
    java:{
     body:'Spring 中使用 @Transactional 声明式事务或 TransactionTemplate 编程式事务（更易控制最小事务范围，避免类内自调用失效）。注意默认只对 RuntimeException 回滚，受检异常须配置 rollbackFor = Exception.class。',
     code:`public void transfer(TransactionTemplate tpl, String from, String to, long amt) {
    tpl.executeWithoutResult(status -> {
        int rows = jdbc.update(
            "UPDATE acc SET bal = bal - ? WHERE name = ? AND bal >= ?",
            amt, from, amt);
        if (rows != 1) {
            throw new IllegalStateException("余额不足");
        }
        jdbc.update("UPDATE acc SET bal = bal + ? WHERE name = ?", amt, to);
    });
}`,
     explain:[
      {at:'public void transfer(',to:'tpl.executeWithoutResult(status -> {',text:'使用 TransactionTemplate 精确划定最小事务边界。'},
      {at:'int rows = jdbc.update(',to:'amt, from, amt);',text:'扣款的同时用 bal >= ? 守卫，防止扣成负数。'},
      {at:'if (rows != 1) {',to:'throw new IllegalStateException("余额不足");',text:'影响行数不为 1 时抛运行时异常，模板自动回滚事务。'},
      {at:'jdbc.update("UPDATE acc SET bal = bal + ?',to:'});',text:'给收款方加钱，任一步失败前面扣款一起回滚。'},
     ],
    },
    python:{
     body:'Python 的 sqlite3 / psycopg / SQLAlchemy 都支持 with 上下文管理器：块内无异常自动 COMMIT，一旦抛出任何异常自动 ROLLBACK。',
     code:`def transfer(conn, src: str, dst: str, amt: int):
    with conn:
        cur = conn.execute(
            "UPDATE acc SET bal = bal - ? WHERE name = ? AND bal >= ?",
            (amt, src, amt),
        )
        if cur.rowcount != 1:
            raise ValueError("余额不足")
        conn.execute(
            "UPDATE acc SET bal = bal + ? WHERE name = ?",
            (amt, dst),
        )`,
     explain:[
      {at:'def transfer(conn, src: str, dst: str, amt: int):',to:'with conn:',text:'使用 with 上下文进入事务：块结束自动提交，抛异常自动回滚。'},
      {at:'cur = conn.execute(',to:'(amt, src, amt),',text:'扣减付款人余额并原子检查余额是否充足。'},
      {at:'if cur.rowcount != 1:',to:'raise ValueError("余额不足")',text:'扣款失败直接抛异常，触发事务自动回滚。'},
      {at:'conn.execute(',to:'(amt, dst),',text:'给收款人加钱；若这一步失败，前面扣款也会回滚。'},
     ],
    },
   },
  },
  {
   title:'自己动手写：原子转账与失败自动回滚',
   body:'补全下面的转账逻辑：只有当转出账户余额充足时才完成扣款与入账；余额不足或中途异常时，确保两边余额分文未动。',
   variants:{
    go:{
     practice:{
      steps:[
       '补全 transfer 中的余额校验与事务提交/回滚逻辑。',
       '在操场运行，验证转 30 成功、转 500 失败且账目保持原样。',
      ],
      expect:'transfer 30: ok | A=70 B=30\ntransfer 500: fail | A=70 B=30',
     },
     code:`package main

import (
	"errors"
	"fmt"
)

func transfer(acct map[string]int, src, dst string, amt int) error {
	snapA, snapB := acct[src], acct[dst]
	rollback := func() { acct[src], acct[dst] = snapA, snapB }
	// TODO 1：先给 dst 加上 amt
	// TODO 2：检查 src 余额是否足够；不足时调用 rollback() 并返回错误
	// TODO 3：扣减 src 余额并返回 nil
	_ = rollback
	return nil
}

func main() {
	acct := map[string]int{"A": 100, "B": 0}
	err1 := transfer(acct, "A", "B", 30)
	fmt.Printf("transfer 30: ok=%v | A=%d B=%d\\n", err1 == nil, acct["A"], acct["B"])
	err2 := transfer(acct, "A", "B", 500)
	fmt.Printf("transfer 500: fail=%v | A=%d B=%d\\n", err2 != nil, acct["A"], acct["B"])
	_ = errors.New
}`,
     explain:[
      {at:'package main',to:')',text:'导入 errors 与 fmt。'},
      {at:'func transfer(',to:'rollback := func() { acct[src], acct[dst] = snapA, snapB }',text:'用前置快照模拟事务撤销（undo log）。'},
      {at:'// TODO 1：先给 dst 加上 amt',to:'return nil',text:'补全入账、余额判断与失败回滚。'},
      {at:'func main() {',to:'_ = errors.New',text:'测试 30 成功、500 失败后状态完全回退。'},
     ],
     solution:{
      code:`package main

import (
	"errors"
	"fmt"
)

func transfer(acct map[string]int, src, dst string, amt int) error {
	snapA, snapB := acct[src], acct[dst]
	rollback := func() { acct[src], acct[dst] = snapA, snapB }
	acct[dst] += amt
	if acct[src] < amt {
		rollback()
		return errors.New("insufficient balance")
	}
	acct[src] -= amt
	return nil
}

func main() {
	acct := map[string]int{"A": 100, "B": 0}
	err1 := transfer(acct, "A", "B", 30)
	fmt.Printf("transfer 30: ok=%v | A=%d B=%d\\n", err1 == nil, acct["A"], acct["B"])
	err2 := transfer(acct, "A", "B", 500)
	fmt.Printf("transfer 500: fail=%v | A=%d B=%d\\n", err2 != nil, acct["A"], acct["B"])
}`,
      explain:[
       {at:'package main',to:')',text:'导入标准库。'},
       {at:'func transfer(',to:'rollback := func() { acct[src], acct[dst] = snapA, snapB }',text:'保存事务开始前的余额快照，用于回滚。'},
       {at:'acct[dst] += amt',text:'先执行第一步加款。'},
       {at:'if acct[src] < amt {',to:'return errors.New("insufficient balance")',text:'检查余额不足时立刻回滚撤销已加的钱，返回错误。'},
       {at:'acct[src] -= amt',to:'return nil',text:'两步均满足条件，完成扣款提交。'},
       {at:'func main() {',to:'fmt.Printf("transfer 500:',text:'运行验证原子性：500 元转账失败后 A 仍是 70，B 仍是 30。'},
      ],
     },
    },
    java:{
     practice:{
      steps:[
       '补全 transfer 的入账、余额检查与失败回滚。',
       '在操场运行确认余额一致。',
      ],
      expect:'transfer 30: ok=true | A=70 B=30\ntransfer 500: fail=true | A=70 B=30',
     },
     code:`import java.util.*;

public class Main {
    static boolean transfer(Map<String, Integer> acct, String src, String dst, int amt) {
        int snapSrc = acct.get(src), snapDst = acct.get(dst);
        // TODO 1：先给 dst 加上 amt
        // TODO 2：若 src 余额 < amt，恢复 snapSrc/snapDst 并返回 false
        // TODO 3：扣减 src 并返回 true
        return false;
    }

    public static void main(String[] args) {
        Map<String, Integer> acct = new HashMap<>(Map.of("A", 100, "B", 0));
        boolean ok1 = transfer(acct, "A", "B", 30);
        System.out.println("transfer 30: ok=" + ok1 + " | A=" + acct.get("A") + " B=" + acct.get("B"));
        boolean ok2 = transfer(acct, "A", "B", 500);
        System.out.println("transfer 500: fail=" + (!ok2) + " | A=" + acct.get("A") + " B=" + acct.get("B"));
    }
}`,
     explain:[
      {at:'import java.util.*;',text:'引入集合类。'},
      {at:'public class Main {',to:'int snapSrc = acct.get(src), snapDst = acct.get(dst);',text:'记录初始状态以备回滚。'},
      {at:'// TODO 1：先给 dst 加上 amt',to:'return false;',text:'TODO：实现带回滚保护的转账逻辑。'},
      {at:'public static void main(String[] args) {',to:'System.out.println("transfer 500:',text:'验证正常转账与余额不足回滚的结果。'},
     ],
     solution:{
      code:`import java.util.*;

public class Main {
    static boolean transfer(Map<String, Integer> acct, String src, String dst, int amt) {
        int snapSrc = acct.get(src), snapDst = acct.get(dst);
        acct.put(dst, snapDst + amt);
        if (snapSrc < amt) {
            acct.put(src, snapSrc);
            acct.put(dst, snapDst);
            return false;
        }
        acct.put(src, snapSrc - amt);
        return true;
    }

    public static void main(String[] args) {
        Map<String, Integer> acct = new HashMap<>(Map.of("A", 100, "B", 0));
        boolean ok1 = transfer(acct, "A", "B", 30);
        System.out.println("transfer 30: ok=" + ok1 + " | A=" + acct.get("A") + " B=" + acct.get("B"));
        boolean ok2 = transfer(acct, "A", "B", 500);
        System.out.println("transfer 500: fail=" + (!ok2) + " | A=" + acct.get("A") + " B=" + acct.get("B"));
    }
}`,
      explain:[
       {at:'import java.util.*;',text:'引入集合。'},
       {at:'public class Main {',to:'acct.put(dst, snapDst + amt);',text:'保存快照后先执行第一步加款。'},
       {at:'if (snapSrc < amt) {',to:'return false;',text:'余额不足时将双方余额还原到快照，保证原子性。'},
       {at:'acct.put(src, snapSrc - amt);',to:'return true;',text:'两步成功则扣减转出方并返回成功。'},
       {at:'public static void main(String[] args) {',to:'System.out.println("transfer 500:',text:'测试验证两次转账后的余额。'},
      ],
     },
    },
    python:{
     practice:{
      steps:[
       '用 Python 自带 sqlite3 补全 transfer 函数的事务控制（COMMIT/ROLLBACK）。',
       '在操场运行验证：第二次转账 500 失败后，小红和小明的余额保持 70/30。',
      ],
      expect:'转账 30 成功： {\'A\': 70, \'B\': 30}\n转账 500 失败已回滚： {\'A\': 70, \'B\': 30}',
     },
     code:`import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE acc (name TEXT PRIMARY KEY, bal INT CHECK (bal >= 0))")
db.execute("INSERT INTO acc VALUES ('A', 100), ('B', 0)")

def transfer(src: str, dst: str, amt: int) -> bool:
    try:
        # TODO 1：开启事务 BEGIN，先给 dst 加 amt，再给 src 扣 amt，最后 COMMIT
        return True
    except sqlite3.IntegrityError:
        # TODO 2：违反 CHECK 约束时执行 ROLLBACK 并返回 False
        return False

print("转账 30 成功：" if transfer("A", "B", 30) else "失败", dict(db.execute("SELECT name, bal FROM acc ORDER BY name")))
print("转账 500 成功" if transfer("A", "B", 500) else "转账 500 失败已回滚：", dict(db.execute("SELECT name, bal FROM acc ORDER BY name")))`,
     explain:[
      {at:'import sqlite3',to:"db.execute(\"INSERT INTO acc VALUES ('A', 100), ('B', 0)\")",text:'创建带 bal >= 0 检查约束的内存账户表。'},
      {at:'def transfer(src: str, dst: str, amt: int) -> bool:',to:'return False',text:'TODO：实现事务开启、加减款、提交与异常处理回滚。'},
      {at:'print("转账 30 成功："',to:'print("转账 500 成功"',text:'分别运行正常转账与超额转账，验证原子性。'},
     ],
     solution:{
      code:`import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE acc (name TEXT PRIMARY KEY, bal INT CHECK (bal >= 0))")
db.execute("INSERT INTO acc VALUES ('A', 100), ('B', 0)")

def transfer(src: str, dst: str, amt: int) -> bool:
    try:
        db.execute("BEGIN")
        db.execute("UPDATE acc SET bal = bal + ? WHERE name = ?", (amt, dst))
        db.execute("UPDATE acc SET bal = bal - ? WHERE name = ?", (amt, src))
        db.execute("COMMIT")
        return True
    except sqlite3.IntegrityError:
        db.execute("ROLLBACK")
        return False

print("转账 30 成功：" if transfer("A", "B", 30) else "失败", dict(db.execute("SELECT name, bal FROM acc ORDER BY name")))
print("转账 500 成功" if transfer("A", "B", 500) else "转账 500 失败已回滚：", dict(db.execute("SELECT name, bal FROM acc ORDER BY name")))`,
      explain:[
       {at:'import sqlite3',to:"db.execute(\"INSERT INTO acc VALUES ('A', 100), ('B', 0)\")",text:'建账户表并初始化 A=100、B=0。'},
       {at:'def transfer(',to:'db.execute("BEGIN")',text:'显式开启数据库事务。'},
       {at:'db.execute("UPDATE acc SET bal = bal + ?',to:'db.execute("COMMIT")',text:'先加后扣：若余额不足会触发 CHECK 约束抛出 IntegrityError，跳过 COMMIT。'},
       {at:'return True',text:'两步成功提交返回 True。'},
       {at:'except sqlite3.IntegrityError:',to:'return False',text:'捕获约束异常，回滚撤销已经执行的加钱操作。'},
       {at:'print("转账 30 成功："',to:'print("转账 500 成功"',text:'打印两次转账后的最终余额。'},
      ],
     },
    },
   },
  },
 ],
 quiz:[
  {
   id:'db-tx-code-1',
   q:'在用户下单的数据库事务中，把“调用第三方快递估价 HTTP 接口”放在事务内部，最严重的后果是？',
   options:['SQL 语法会被自动修改','长时间持锁与占满连接池','数据库会自动升级为隔离度最高','订单表主键不再按顺序递增'],
   why:['接口调用不会修改 SQL 语法。','','数据库不会自动升级全局隔离级别。','主键生成与外部接口无关。'],
   answer:1,
   explain:'网络调用耗时不可控，会让数据库行锁与连接被长期占用，高并发下引发大面积等待甚至雪崩。',
  },
  {
   id:'db-tx-code-2',
   q:'某抢购接口用“先 SELECT stock，大于 0 再 UPDATE stock-1”扣库存，在 100 个并发下最可能发生？',
   options:['数据库自动串行执行不会出错','多个请求同时读到有库存而超卖','查询语句会直接报语法错误','触发唯一约束冲突并全部失败'],
   why:['普通 SELECT 快照读不加锁，不会串行阻塞。','','语法合法，问题出在并发竞态。','普通更新没有唯一冲突。'],
   answer:1,
   explain:'读和写分开成两步，中间没有加锁也没有在 UPDATE 里判断 stock > 0，高并发必然超卖。',
  },
  {
   id:'db-tx-code-3',
   type:'multi',
   q:'要在高并发下保证“同一个请求 ID（req_id）最多只扣款一次”，哪些做法可靠？（多选）',
   options:['数据库建 req_id 唯一索引','应用内存里用 Map 记 req_id','同一事务里先插去重表再扣款','先 SELECT 查不存在再 INSERT'],
   why:['','应用内存 Map 重启丢失且多实例不共享。','','先查再插存在并发竞态漏洞，两个请求会同时查到不存在。'],
   answers:[0,2],
   explain:'幂等最终要靠数据库的唯一约束原子兜底，并把去重记录与业务修改放在同一个本地事务中。',
  },
  {
   id:'db-tx-code-4',
   type:'judge',
   q:'乐观锁更新 UPDATE goods SET stock = stock - 1, version = version + 1 WHERE id = ? AND version = ? 需要提前执行 SELECT ... FOR UPDATE。',
   answer:false,
   explain:'乐观锁靠版本号 CAS 对比解决并发冲突，不需要提前加悲观行锁。',
  },
  {
   id:'db-tx-code-5',
   type:'fill',
   q:'Go 的 database/sql 开启事务后通常立即写 defer tx.____()，防止中途提前 return 导致事务未关闭而一直持锁。',
   accepted:['Rollback','rollback','Rollback()'],
   explain:'若已经 Commit 成功，后续 defer 的 Rollback 会安全返回 sql.ErrTxDone 而不影响已提交数据。',
  },
  {
   id:'db-tx-code-6',
   q:'关于 Spring @Transactional 注解，下面哪种写法会导致事务完全不生效？',
   options:['注解在 public 服务方法上','同类的非事务方法直接内部调用','方法内抛出 RuntimeException','使用默认传播行为 REQUIRED'],
   why:['public 方法是代理拦截的正常前提。','','默认情况下运行时异常正好会触发事务回滚。','REQUIRED 是最常用的标准传播行为。'],
   answer:1,
   explain:'Spring 事务依赖代理对象拦截调用，同一个类内部直接 this.method() 调用绕过了代理，导致注解失效。',
  },
  {
   id:'db-tx-code-7',
   type:'judge',
   q:'如果一个事务里执行了 A 扣款，但还没提交时数据库崩溃，重启后 A 的扣款会保留下来。',
   answer:false,
   explain:'未提交事务在崩溃恢复时会根据 undo log 回滚，保证事务的原子性。',
  },
  {
   id:'db-tx-code-8',
   type:'code',
   q:'请编写带事务与条件更新的扣库存函数 deductStock：开启事务，执行条件更新（stock >= qty），若影响行数不为 1 则回滚并返回失败；成功后在同一事务内插入扣减流水并提交。',
   code:`// TODO: 请实现带事务与防超卖检查的 deductStock`,
   reference:`func deductStock(ctx context.Context, db *sql.DB, orderID, skuID int64, qty int) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?", qty, skuID, qty)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil || n != 1 {
		return errors.New("stock not enough")
	}
	if _, err := tx.ExecContext(ctx, "INSERT INTO stock_logs (order_id, sku_id, qty) VALUES (?, ?, ?)", orderID, skuID, qty); err != nil {
		return err
	}
	return tx.Commit()
}`,
   references:{
    go:`func deductStock(ctx context.Context, db *sql.DB, orderID, skuID int64, qty int) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?", qty, skuID, qty)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil || n != 1 {
		return errors.New("stock not enough")
	}
	if _, err := tx.ExecContext(ctx, "INSERT INTO stock_logs (order_id, sku_id, qty) VALUES (?, ?, ?)", orderID, skuID, qty); err != nil {
		return err
	}
	return tx.Commit()
}`,
    java:`void deductStock(TransactionTemplate tpl, JdbcTemplate jdbc, long orderId, long skuId, int qty) {
    tpl.executeWithoutResult(status -> {
        int updated = jdbc.update(
            "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?",
            qty, skuId, qty);
        if (updated != 1) {
            throw new IllegalStateException("stock not enough");
        }
        jdbc.update(
            "INSERT INTO stock_logs (order_id, sku_id, qty) VALUES (?, ?, ?)",
            orderId, skuId, qty);
    });
}`,
    python:`def deduct_stock(conn, order_id: int, sku_id: int, qty: int) -> None:
    with conn:
        cur = conn.execute(
            "UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?",
            (qty, sku_id, qty),
        )
        if cur.rowcount != 1:
            raise ValueError("stock not enough")
        conn.execute(
            "INSERT INTO stock_logs (order_id, sku_id, qty) VALUES (?, ?, ?)",
            (order_id, sku_id, qty),
        )`,
   },
   points:[
    '开启数据库事务并保证异常/失败时自动回滚',
    'UPDATE 语句中附带 AND stock >= ? 原子防超卖',
    '检查影响行数是否等于 1',
    '同一事务内插入流水记录并提交',
   ],
   explain:'条件更新 + 检查影响行数 + 事务流水写入，是电商扣库存最经典、低锁竞争的模板。',
  },
 ],
};
