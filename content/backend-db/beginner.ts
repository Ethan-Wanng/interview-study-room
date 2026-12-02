import type {AiLevel} from '../journey';

// MySQL 与关系型数据库 · 入门（第 1–3 关）：Docker 启库建表 → 单表 CRUD 与分页 → ER 建模与业务拆表。
export const dbSetup:AiLevel={
 id:'db-setup',
 title:'数据库起步：Docker 启 MySQL 与建表类型',
 summary:'本地拉起真实 MySQL，掌握表行列、字段类型、主键和基本约束',
 lessons:[
  {
   title:'为什么后端不能只靠内存和文件存数据',
   body:'程序跑在内存里，进程一重启、机器一断电，用户、余额和订单就全没了。直接存 JSON 或 CSV 文件也会立刻遇到三个难题：\n一、并发写会互相覆盖：两个请求同时改余额，后写的把先写的覆盖掉；\n二、查一条要扫全文件：几百万行记录里按订单号找一行会慢到超时；\n三、写一半崩溃会坏文件：转账扣了 A 没加 B，数据就永久对不上了。\nMySQL 这类关系型数据库一次解决持久存储、并发控制、索引检索和事务原子性，是绝大多数后端服务的基石。',
  },
  {
   title:'动手搭环境：一条命令启动真实 MySQL 8',
   body:'以前学数据库常卡在本地安装。用 Docker 一条命令就能起一个干净的 MySQL 8.4 实例，练完随时删掉重来，不污染系统。\n如果还没装 Docker，后面的纯 SQL 卡片也可以先点「在操场运行」用内置 SQL 环境直接执行。',
   practice:{
    steps:[
     '确认已安装并启动 Docker Desktop（终端运行 docker --version 能看到版本号）。',
     '执行下面的命令启动 MySQL 容器，端口 3306，默认库名 shop，密码 lab_password。',
     '运行 docker exec -it be-lab-mysql mysql -uroot -plab_password shop 连入客户端。',
     '在 mysql> 提示符下输入 SELECT VERSION(); 看一眼版本号，确认连接成功。',
    ],
    expect:'+-----------+\n| VERSION() |\n+-----------+\n| 8.4.x     |\n+-----------+',
   },
   code:`docker run -d --name be-lab-mysql \
  -e MYSQL_ROOT_PASSWORD=lab_password \
  -e MYSQL_DATABASE=shop \
  -p 3306:3306 mysql:8.4`,
   explain:[
    {at:'docker run -d --name be-lab-mysql',text:'后台启动一个名为 be-lab-mysql 的容器。'},
    {at:'-e MYSQL_ROOT_PASSWORD=lab_password',text:'设置 root 密码，仅用于本地实验。'},
    {at:'-e MYSQL_DATABASE=shop',text:'容器首次启动时自动创建 shop 数据库。'},
    {at:'-p 3306:3306 mysql:8.4',text:'把容器的 3306 端口映射到本机，后面 Go/Java/Python 代码都连这个端口。'},
   ],
  },
  {
   title:'表、行、列和 SQL 的四类语句',
   body:'数据库像一个严格式表格柜：\n库（Database）：按系统隔离（如 shop）；\n表（Table）：按业务对象拆分（users、products、orders）；\n列（Column）：字段名与严格的数据类型；\n行（Row）：一条具体记录。\nSQL 按用途分四类：\nDDL（建/改结构）：CREATE TABLE、ALTER TABLE；\nDML（增删改数据）：INSERT、UPDATE、DELETE；\nDQL（查数据）：SELECT；\nTCL（事务控制）：BEGIN、COMMIT、ROLLBACK。',
  },
  {
   title:'字段类型怎么选：整数、字符串、金额与时间',
   body:'选型铁律：够用、精确、尽量小，别一把梭 VARCHAR(255) 和 TEXT。\n一、ID 与整数：主键常用 BIGINT UNSIGNED（或自增 BIGINT），状态枚举用 TINYINT；\n二、字符串：固定短值（如国家码 CN）用 CHAR(2)；长度变化的昵称用 VARCHAR(64)；长度单位是字符数，字符集统一选 utf8mb4（支持 emoji）；\n三、金额：用 DECIMAL(10,2) 或整数存“分”（BIGINT），不要用 FLOAT/DOUBLE（二进制浮点连 0.1+0.2 都有误差）；\n四、时间：DATETIME(3) 或 TIMESTAMP，不要用字符串存时间，否则范围筛选和时区换算都会踩坑。',
  },
  {
   title:'主键与约束：让数据库替你守住底线',
   body:'约束不是可选项，而是防止脏数据进库的第一道防线：\nPRIMARY KEY：主键，唯一且非空，InnoDB 会按主键顺序把整行数据存进 B+ 树；\nNOT NULL + DEFAULT：尽量给核心字段加 NOT NULL 和合理默认值，减少代码里满屏空指针判断；\nUNIQUE：业务唯一键（如 email、order_no），并发下靠数据库原子防重；\nCHECK：规则检查（如 price >= 0）。\n注意：不要把手机号、身份证这类业务字段当主键，改号或脱敏会牵一发动全身；用无业务含义的 BIGINT 自增 ID（或雪花 ID）更稳妥。',
   code:`CREATE TABLE products (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    sku        VARCHAR(32) NOT NULL UNIQUE,
    title      VARCHAR(100) NOT NULL,
    price_cent BIGINT NOT NULL CHECK (price_cent >= 0),
    stock      INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);`,
   explain:[
    {at:'CREATE TABLE products (',text:'创建商品表 products。'},
    {at:'id         BIGINT PRIMARY KEY AUTO_INCREMENT,',text:'无业务含义的自增 BIGINT 主键，InnoDB 聚集索引按它组织数据。'},
    {at:'sku        VARCHAR(32) NOT NULL UNIQUE,',text:'商品编码必填且全表唯一，数据库自动为它建唯一索引。'},
    {at:'title      VARCHAR(100) NOT NULL,',text:'商品标题最多 100 个字符，不允许为 NULL。'},
    {at:'price_cent BIGINT NOT NULL CHECK (price_cent >= 0),',text:'价格用整数存“分”，避免浮点误差，并约束不能为负。'},
    {at:'stock      INT NOT NULL DEFAULT 0,',text:'库存默认 0，不为 NULL，做 stock - 1 运算更安全。'},
    {at:'created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP',to:');',text:'插入时不传创建时间就自动填入当前时间。'},
   ],
  },
  {
   title:'动手试试：建两张表并验证约束报错',
   body:'直接在 MySQL（或代码操场内置 SQL）里建 users 和 products 两张表，插入正常数据，再故意触发一次 NOT NULL 和 UNIQUE 报错，亲眼看看数据库如何拦截脏数据。',
   practice:{
    steps:[
     '打开 SQL 操场（点下方按钮）或连入本地 be-lab-mysql。',
     '运行下面的建表与插入语句，观察最后 SELECT 的输出。',
     '取消注释最后两条错误语句中的任意一条再运行，确认数据库报错拦截。',
    ],
    expect:'id | name | email\n1  | Tom  | tom@x.com\n2  | Amy  | amy@x.com',
   },
   code:`CREATE TABLE users (
    id    BIGINT PRIMARY KEY AUTO_INCREMENT,
    name  VARCHAR(50) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE
);

INSERT INTO users (name, email) VALUES
    ('Tom', 'tom@x.com'),
    ('Amy', 'amy@x.com');

SELECT id, name, email FROM users ORDER BY id;`,
   explain:[
    {at:'CREATE TABLE users (',to:');',text:'建用户表，要求 name 非空、email 非空且唯一。'},
    {at:'INSERT INTO users (name, email) VALUES',to:"('Amy', 'amy@x.com');",text:'批量插入两行，id 会自动分配为 1 和 2。'},
    {at:'SELECT id, name, email FROM users ORDER BY id;',text:'按主键升序查出刚插入的两行验证结果。'},
   ],
  },
  {
   title:'ALTER TABLE：线上加字段的常见注意点',
   body:'业务迭代经常要给已有表加列或改索引。小表直接 ALTER TABLE 几毫秒就完，大表（几百万行以上）如果锁表重建，线上写入全会堵死。\n实用规范：\n一、加字段尽量设为 NOT NULL 并带 DEFAULT 值（MySQL 8.0 默认支持 INSTANT 加列，瞬时完成，不拷表）；\n二、别在业务高峰期对大表做改字段类型、删列或改字符集；\n三、用 SHOW CREATE TABLE 表名 随时查看当前真实表结构，不要靠猜。',
   code:`ALTER TABLE users ADD COLUMN status TINYINT NOT NULL DEFAULT 1;
SHOW CREATE TABLE users;`,
   explain:[
    {at:'ALTER TABLE users ADD COLUMN status TINYINT NOT NULL DEFAULT 1;',text:'给用户表增加状态列，带默认值时 MySQL 8 可瞬间完成。'},
    {at:'SHOW CREATE TABLE users;',text:'查看完整的建表语句，包括引擎、字符集和所有索引定义。'},
   ],
  },
  {
   title:'排障习惯：字符集乱码与时区错乱怎么防',
   body:'新手上线最常踩的两个环境坑：\n一、写入 emoji 报错 Incorrect string value：建库或连接使用了旧的 utf8（MySQL 里它只支持最多 3 字节字符）。统一显式指定 utf8mb4；\n二、存进去的时间差 8 小时：应用和数据库时区不一致。服务端代码统一用 UTC 或显式连接参数 loc=Asia%2FShanghai / serverTimezone=Asia/Shanghai，DATETIME 存绝对含义或统一约定。',
  },
 ],
 quiz:[
  {
   id:'db-setup-1',
   q:'订单表要存储商品单价（如 19.99 元），下面哪种字段类型设计最合适？',
   options:['FLOAT(10,2) 单精度','DECIMAL(10,2) 或存分','DOUBLE(12,2) 双精度','VARCHAR(20) 字符串'],
   why:['FLOAT 是二进制近似浮点，金额累加会出现几分钱偏差。','','DOUBLE 同样存在二进制浮点精度误差。','字符串无法直接做数值求和与范围比较。'],
   answer:1,
   explain:'金额计算要求绝对精确，应使用 DECIMAL 定点数或用整数 BIGINT 存储“分”。',
  },
  {
   id:'db-setup-2',
   q:'往 users 表插入一条含表情符号（emoji）的昵称时报错 Incorrect string value，最可能的原因是？',
   options:['VARCHAR 长度设成了 50','表的字符集用了 utf8mb3','主键自增到达了上限','该列没有设置 DEFAULT 值'],
   why:['50 个字符足够存短昵称，不会触发非法字符报错。','','自增到达上限报的是主键溢出或冲突，不是字符编码错误。','没设默认值在显式传值时不会报错。'],
   answer:1,
   explain:'MySQL 旧的 utf8（utf8mb3）最多 3 字节，emoji 需要 4 字节，必须用 utf8mb4。',
  },
  {
   id:'db-setup-3',
   type:'multi',
   q:'关于表主键（PRIMARY KEY）的设计原则，下面哪些做法更合理？（多选）',
   options:['使用无业务含义的自增 BIGINT','建表后尽量保持主键值稳定','要求主键非空且全表唯一','不把用户手机号直接当主键'],
   why:['','','',''],
   answers:[0,1,2,3],
   explain:'主键应满足非空、唯一、尽量稳定、长度小；手机号会更换且涉及隐私，不适合做主键。',
  },
  {
   id:'db-setup-4',
   type:'judge',
   q:'MySQL 中定义 VARCHAR(50) 表示最多存 50 个字节，在 utf8mb4 下大约只能存 12 个汉字。',
   answer:false,
   explain:'MySQL 5.x 之后 VARCHAR(M) 中的 M 指的是字符数而不是字节数，VARCHAR(50) 可以存 50 个汉字或 50 个 emoji。',
  },
  {
   id:'db-setup-5',
   type:'fill',
   q:'查看表 users 的完整建表语句和当前索引定义的 SQL 命令是 SHOW ____ TABLE users;',
   accepted:['CREATE','create'],
   explain:'SHOW CREATE TABLE 表名 可以看到最真实的列类型、默认值、字符集和索引定义。',
  },
  {
   id:'db-setup-6',
   q:'下面哪条语句属于 DDL（数据定义语言），会修改表结构而非表内数据？',
   options:['INSERT INTO users ...','ALTER TABLE users ADD ...','UPDATE users SET ...','DELETE FROM users ...'],
   why:['INSERT 属于 DML，用来插入新数据行。','','UPDATE 属于 DML，用来修改已有数据行。','DELETE 属于 DML，用来删除数据行。'],
   answer:1,
   explain:'CREATE / ALTER / DROP 属于 DDL，负责定义和变更表结构。',
  },
  {
   id:'db-setup-7',
   type:'judge',
   q:'在列定义中加上 NOT NULL DEFAULT 0，可以减少业务查询后对 NULL 值的额外判空和三值逻辑陷阱。',
   answer:true,
   explain:'明确默认值并禁止 NULL（确需表达“未知/未填”除外）能让查询条件和索引更简单可靠。',
  },
  {
   id:'db-setup-8',
   type:'code',
   q:'请编写一条建表 SQL，创建一张订单表 orders：包含自增 BIGINT 主键 id、非空唯一的订单号 order_no（最多 32 字符）、非空用户 ID user_id（BIGINT）、金额 amount_cent（BIGINT 非空，默认 0）、以及创建时间 created_at（DATETIME 非空）。',
   code:`-- TODO: 补全 orders 建表语句
CREATE TABLE orders (
    ...
);`,
   reference:`CREATE TABLE orders (
    id          BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_no    VARCHAR(32) NOT NULL UNIQUE,
    user_id     BIGINT NOT NULL,
    amount_cent BIGINT NOT NULL DEFAULT 0,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);`,
   points:[
    'id 为 BIGINT PRIMARY KEY AUTO_INCREMENT',
    'order_no 为 VARCHAR(32) NOT NULL UNIQUE',
    'user_id 为 BIGINT NOT NULL',
    'amount_cent 为 BIGINT NOT NULL DEFAULT 0',
    'created_at 为 DATETIME NOT NULL',
   ],
   explain:'建表时先想清楚主键、唯一约束、非空与默认值、金额用分存储。',
   interview:'q-fcb3818197d74840',
  },
 ],
};

export const dbCrud:AiLevel={
 id:'db-crud',
 title:'单表增删改查：筛选、排序与分页',
 summary:'写对 CRUD、防住 NULL 坑、掌握幂等写入与安全更新',
 lessons:[
  {
   title:'INSERT 进阶：批量写入与冲突更新',
   body:'一条条循环 INSERT 每条都要走一次网络往返，导入 1000 条要几秒；写成单条多值 INSERT VALUES (...), (...) 几十毫秒就够了。\n遇到唯一键冲突时，业务常需要“不存在就插入，存在就更新”：\nINSERT INTO ... ON DUPLICATE KEY UPDATE（MySQL）或 INSERT IGNORE（跳过冲突）。这比应用层“先查再插”少一次往返，还避免了并发竞态。',
   code:`INSERT INTO products (sku, title, price_cent, stock)
VALUES
    ('SKU-101', '机械键盘', 29900, 10),
    ('SKU-102', '无线鼠标', 12900, 25)
ON DUPLICATE KEY UPDATE
    stock = stock + VALUES(stock);`,
   explain:[
    {at:'INSERT INTO products (sku, title, price_cent, stock)',text:'指定要写入的列，不要依赖表字段默认顺序。'},
    {at:'VALUES',to:"('SKU-102', '无线鼠标', 12900, 25)",text:'一次写入多行，减少网络往返次数。'},
    {at:'ON DUPLICATE KEY UPDATE',to:'stock = stock + VALUES(stock);',text:'如果 sku 唯一索引冲突，就改成把本次传入的库存累加到原库存上。'},
   ],
  },
  {
   title:'SELECT 筛选：WHERE 条件与 NULL 的三值逻辑',
   body:'SELECT 最核心的过滤是 WHERE，常用 IN、BETWEEN（闭区间，含两端）、LIKE（% 匹配任意多字符，_ 匹配单个字符）。\n新手最容易踩的坑是 NULL：\n在 SQL 里 NULL 表示“未知”，结果只有三种：TRUE、FALSE、UNKNOWN。\n所以 phone = NULL 和 phone != NULL 永远不会匹配任何行！判断空值必须用 IS NULL 或 IS NOT NULL；在 WHERE status != 1 时，status 为 NULL 的行也会被顺带过滤掉。',
   code:`SELECT id, title, price_cent
FROM products
WHERE stock > 0
  AND price_cent BETWEEN 10000 AND 50000
  AND deleted_at IS NULL
ORDER BY price_cent DESC, id ASC
LIMIT 10 OFFSET 0;`,
   explain:[
    {at:'SELECT id, title, price_cent',text:'只查界面需要的列，避免 SELECT * 多读无用字段。'},
    {at:'FROM products',text:'指定查询商品表。'},
    {at:'WHERE stock > 0',to:'AND deleted_at IS NULL',text:'筛选有库存、价格在 100–500 元之间且未软删除的商品；判断 NULL 必须用 IS NULL。'},
    {at:'ORDER BY price_cent DESC, id ASC',text:'按价格倒序；价格相同时用唯一的 id 做第二排序键，防止分页时行顺序抖动。'},
    {at:'LIMIT 10 OFFSET 0;',text:'取第 1 页的 10 条（在 MySQL 里也可简写为 LIMIT 0, 10）。'},
   ],
  },
  {
   title:'排序与分页稳定性的隐藏坑',
   body:'如果 ORDER BY 后面的列有大量重复值（比如都按 created_at 或 status 排序），第 1 页和第 2 页交界处的数据在两次查询之间可能出现“重复出现”或“漏掉一条”。\n解决办法非常简单：在 ORDER BY 最后永远加上主键 id（例如 ORDER BY created_at DESC, id DESC），让排序结果彻底确定。\n另外，OFFSET 越大越慢（翻到第 10000 页要先数并丢掉前面 10 万行），高阶关会教你用游标分页解决。',
  },
  {
   title:'安全 UPDATE 与 DELETE：防误删三件套',
   body:'线上删库/改全表事故往往源于一条忘了写 WHERE 的 UPDATE 或 DELETE。\n日常保命三件套：\n一、手写更新或删除前，先用同样的 WHERE 跑一遍 SELECT COUNT(*) 确认影响范围；\n二、更新或删除带上明确的 LIMIT（仅单表维护时）或事务包裹（BEGIN → 确认行数 → COMMIT/ROLLBACK）；\n三、核心业务数据尽量用“逻辑删除（软删除）”：加 deleted_at 字段或 status 状态位，把“删”变成 UPDATE ... SET deleted_at = NOW()，出事能秒级恢复。',
  },
  {
   title:'动手试试：SQL 实战筛选与条件更新',
   body:'我们在内存库里跑一遍商品表的批量插入、NULL 过滤坑点演示，以及带边界条件 stock >= ? 的安全更新（同时把剩余库存查出来）。',
   practice:{
    steps:[
     '点击下方「在操场运行」或连入本地 MySQL，执行下面这段 SQL。',
     '注意第 2 条查询用了 != 0 时，deleted_at 为 NULL 的行为表现。',
     '把扣减库存的 3 改成 100，看看 UPDATE 影响行数为 0 时库存不会变成负数。',
    ],
    expect:'有库存且未删除：2 条\n扣减 3 件后鼠标库存：7',
   },
   code:`CREATE TABLE items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(50) NOT NULL,
    stock INT NOT NULL,
    note VARCHAR(50)
);

INSERT INTO items (name, stock, note) VALUES
    ('键盘', 5, '热销'),
    ('鼠标', 10, NULL),
    ('旧耳机', 0, '停产');

SELECT name, stock FROM items
WHERE stock > 0 AND note IS NULL;

UPDATE items SET stock = stock - 3 WHERE name = '鼠标' AND stock >= 3;
SELECT name, stock FROM items WHERE name = '鼠标';`,
   explain:[
    {at:'CREATE TABLE items (',to:');',text:'建立实验表 items，note 列允许为 NULL。'},
    {at:'INSERT INTO items (name, stock, note) VALUES',to:"('旧耳机', 0, '停产');",text:'插入 3 条测试数据，鼠标的 note 为 NULL。'},
    {at:'SELECT name, stock FROM items',to:'WHERE stock > 0 AND note IS NULL;',text:'筛选有库存且备注为空的行，只有用 IS NULL 才能匹配到鼠标。'},
    {at:'UPDATE items SET stock = stock - 3 WHERE name = \'鼠标\' AND stock >= 3;',text:'带库存底线检查的条件更新：不够 3 件就一行都不改。'},
    {at:'SELECT name, stock FROM items WHERE name = \'鼠标\';',text:'验证扣减后库存正好变成 7。'},
   ],
  },
  {
   title:'自己动手写：写一条安全的条件更新与分页查询',
   body:'补全下面的 SQL 任务：把未删除商品中库存大于 0 的记录，按销量倒序取第 2 页（每页 2 条）；再对指定商品扣减 2 件库存，保证不扣成负数。',
   practice:{
    steps:[
     '先在心里写出两条 SQL，再点「在操场运行」验证输出。',
     '卡住时展开下方的参考答案对照。',
    ],
    expect:'第 2 页商品：键盘、支架',
   },
   code:`CREATE TABLE goods (
    id INT PRIMARY KEY,
    name VARCHAR(40) NOT NULL,
    sales INT NOT NULL,
    stock INT NOT NULL,
    deleted TINYINT NOT NULL DEFAULT 0
);
INSERT INTO goods VALUES
    (1, '显示器', 50, 8, 0), (2, '鼠标', 90, 15, 0),
    (3, '键盘', 40, 5, 0), (4, '支架', 40, 2, 0), (5, '旧线缆', 99, 10, 1);

-- TODO 1：查未删除且 stock > 0 的第 2 页（每页 2 条），按销量降序、id 升序
SELECT id, name FROM goods ...;

-- TODO 2：给 id=4 的支架扣减 2 件库存（前提是库存足够）
UPDATE goods ...;`,
   explain:[
    {at:'CREATE TABLE goods (',to:'(5, \'旧线缆\', 99, 10, 1);',text:'准备 5 条测试数据，其中 3 号和 4 号销量同为 40，5 号已软删除。'},
    {at:'SELECT id, name FROM goods ...;',text:'TODO 1：补全 WHERE 条件、双字段排序和 LIMIT/OFFSET。'},
    {at:'UPDATE goods ...;',text:'TODO 2：补全 SET 与带库存判断的 WHERE 条件。'},
   ],
   solution:{
    code:`SELECT id, name
FROM goods
WHERE deleted = 0 AND stock > 0
ORDER BY sales DESC, id ASC
LIMIT 2 OFFSET 2;

UPDATE goods
SET stock = stock - 2
WHERE id = 4 AND stock >= 2 AND deleted = 0;`,
    explain:[
     {at:'SELECT id, name',to:'WHERE deleted = 0 AND stock > 0',text:'只查未删除且有库存的商品。'},
     {at:'ORDER BY sales DESC, id ASC',text:'按销量降序；销量同为 40 时按 id 升序稳定排序。'},
     {at:'LIMIT 2 OFFSET 2;',text:'每页 2 条，第 2 页跳过前 2 条。'},
     {at:'UPDATE goods',to:'WHERE id = 4 AND stock >= 2 AND deleted = 0;',text:'原子判断库存 >= 2 且未删除后再扣减，防止超卖。'},
    ],
   },
  },
 ],
 quiz:[
  {
   id:'db-crud-1',
   q:'想查出 users 表中邮箱（email）还没填写（为 NULL）的用户，正确的条件写法是？',
   options:['WHERE email = NULL','WHERE email IS NULL','WHERE email == ""','WHERE NOT email'],
   why:['SQL 里任何值和 NULL 用 = 比较结果都是 UNKNOWN，不会命中任何行。','','空字符串不等于 NULL，这两者在数据库里含义不同。','NOT email 会把 NULL 转为 UNKNOWN，同样查不到。'],
   answer:1,
   explain:'SQL 采用三值逻辑，判断空值必须用 IS NULL 或 IS NOT NULL。',
  },
  {
   id:'db-crud-2',
   q:'分页查询按创建时间倒序 ORDER BY created_at DESC LIMIT 10 OFFSET 10，偶尔出现翻页后重复同一条数据，最好的改进是？',
   options:['去掉 ORDER BY 排序','加第二排序键 id ASC','把 OFFSET 改为 20','把 SELECT 列改成 *'],
   why:['去掉排序后返回顺序完全依赖物理存储，更容易乱序。','','OFFSET 改大只会跳过更多行，无法解决相同时间戳排序不稳定的问题。','查询哪些列不影响排序的确定性。'],
   answer:1,
   explain:'当主排序列存在重复值时，追加唯一主键 id 作为次级排序键才能让分页结果稳定。',
  },
  {
   id:'db-crud-3',
   type:'multi',
   q:'关于线上执行 UPDATE 和 DELETE 的安全规范，哪些做法值得推荐？（多选）',
   options:['更新前先用同条件查数量','重要业务数据优先软删除','删全表数据时省略 WHERE','扣减库存时附带 stock >= ?'],
   why:['','','不带 WHERE 的 DELETE 会清空整张表，属于高危操作。',''],
   answers:[0,1,3],
   explain:'先查后改、核心数据软删除、以及在 WHERE 里做条件守卫（防超卖），是日常开发的基本安全习惯。',
  },
  {
   id:'db-crud-4',
   type:'judge',
   q:'条件 WHERE status != 2 会把 status 为 NULL 的行也一并查出来。',
   answer:false,
   explain:'NULL != 2 的求值结果是 UNKNOWN 而非 TRUE，因此 NULL 行会被过滤掉，需要额外写 OR status IS NULL。',
  },
  {
   id:'db-crud-5',
   type:'fill',
   q:'在 MySQL 中，插入数据时遇到唯一键冲突想改为更新已有行，使用的子句是 ON ____ KEY UPDATE。',
   accepted:['DUPLICATE','duplicate'],
   explain:'INSERT ... ON DUPLICATE KEY UPDATE 可以原子地完成“不存在则插入，存在则更新”。',
  },
  {
   id:'db-crud-6',
   q:'用条件 UPDATE 防止库存扣成负数时，下面哪种写法最稳妥？',
   options:['先查余额再执行单行更新','UPDATE 带库存条件扣减','先扣成负数再用事务回滚','关闭库存字段的非空检查'],
   why:['先查后改在并发请求下会发生超卖。','','先把余额扣成负再回滚不如直接在 WHERE 里拦截来得简洁、少锁冲突。','关闭非空约束只会让数据质量更差。'],
   answer:1,
   explain:'把判断条件放进 UPDATE 的 WHERE 子句里，由数据库单条语句原子判断并扣减。',
  },
  {
   id:'db-crud-7',
   type:'judge',
   q:'一次插入 500 行数据时，使用单条多值 INSERT VALUES (...), (...) 通常比循环执行 500 次单行 INSERT 快得多。',
   answer:true,
   explain:'批量 INSERT 减少了 499 次网络往返、SQL 解析和事务日志刷盘开销。',
  },
  {
   id:'db-crud-8',
   type:'code',
   q:'表结构：orders(id, user_id, amount, status, created_at)。请写出一条 SQL：查询 user_id 为 100 且 status 为 \'paid\' 的订单第 2 页数据（每页 20 条），按创建时间倒序、id 倒序排列，只返回 id 和 amount 两列。',
   code:`-- TODO: 查询用户 100 已支付订单的第 2 页
SELECT ...`,
   reference:`SELECT id, amount
FROM orders
WHERE user_id = 100 AND status = 'paid'
ORDER BY created_at DESC, id DESC
LIMIT 20 OFFSET 20;`,
   points:[
    '只查询 id, amount 两列',
    'WHERE 过滤 user_id = 100 且 status = \'paid\'',
    'ORDER BY created_at DESC, id DESC 保证分页稳定',
    'LIMIT 20 OFFSET 20（或 LIMIT 20, 20）取第 2 页',
   ],
   explain:'分页必带确定性排序，第 2 页（每页 20 条）偏移量为 20。',
  },
 ],
};

export const dbModeling:AiLevel={
 id:'db-modeling',
 title:'表关系与 ER 建模：把业务拆成好用的表',
 summary:'一对多、多对多、逻辑外键、范式与反范式冗余快照',
 lessons:[
  {
   title:'为什么不能把所有数据塞进一张大表',
   body:'假如把订单表建成：order_id、user_name、user_phone、item1_name、item2_name……很快会崩溃：\n一、一个订单买 10 种商品，表列就不够用了；\n二、用户改一次手机号，要更新他过去一万笔订单；\n三、大部分列都是空的，查询和索引体积暴涨。\n表设计的目标就是“每个实体一张表，用 ID 关联起来”。',
  },
  {
   title:'三种表关系：1:1、1:N 和 M:N',
   body:'一、一对一（1:1）：比如 users（高频账号信息）和 user_profiles（低频长文本简介）。拆表让主表行更瘦、每页能装更多行，查询更快；\n二、一对多（1:N）：一个用户有多个订单。做法是在“多”的那一侧（orders）放一个 user_id 列指向 users.id；\n三、多对多（M:N）：一个订单有多个商品，一个商品也会出现在多个订单里。必须在中间建一张关联表（如 order_items），每行记录 (order_id, product_id, qty, unit_price)。',
   code:`CREATE TABLE order_items (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_id   BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    qty        INT NOT NULL,
    unit_price BIGINT NOT NULL,
    UNIQUE KEY uk_order_product (order_id, product_id)
);`,
   explain:[
    {at:'CREATE TABLE order_items (',to:'id         BIGINT PRIMARY KEY AUTO_INCREMENT,',text:'订单明细表，用来拆解“订单”和“商品”的多对多关系。'},
    {at:'order_id   BIGINT NOT NULL,',to:'product_id BIGINT NOT NULL,',text:'分别关联订单表和商品表的主键。'},
    {at:'qty        INT NOT NULL,',to:'unit_price BIGINT NOT NULL,',text:'购买数量与下单瞬间的商品单价快照（下面会讲为什么不能省）。'},
    {at:'UNIQUE KEY uk_order_product (order_id, product_id)',to:');',text:'同一个订单里同一件商品只占一行（数量累加），用联合唯一约束防重。'},
   ],
  },
  {
   title:'物理外键（FOREIGN KEY）还是逻辑外键？',
   body:'物理外键是由数据库强制检查 REFERENCES 约束；互联网高并发后端几乎都用“逻辑外键”（只保留 user_id 字段和索引，不在数据库加 FOREIGN KEY 约束），原因有三：\n一、性能开销：每次插/删子表都要去父表检查加锁，容易引发死锁；\n二、耦合与分库分表：一旦把用户库和订单库拆开，跨库根本没法建物理外键；\n三、批量导入和表结构调整受阻。\n数据一致性交给应用代码校验 + 定时对账任务保障；但在中间关联表里别忘了给 user_id、order_id 建普通索引，否则关联查询会全表扫。',
  },
  {
   title:'范式与“反范式”：什么时候该故意冗余字段',
   body:'第三范式（3NF）强调“非主属性只依赖主键，不要存重复数据”。但真实业务里经常需要刻意冗余：\n一、历史快照必须冗余：商品今天涨价了，用户去年下的订单金额绝不能跟着变！所以 order_items 必须冗余一份当时的 unit_price 和 title；\n二、高频列表少一次 JOIN：如果订单列表每页都要展示买家昵称，可以在 orders 里冗余 user_name，减少一次跨表或跨服务查询（前提是允许旧订单不随改名变化，或改名后异步同步）。',
  },
  {
   title:'通用审计字段与自增 ID 跳号',
   body:'团队建表通常统一带几个基础字段：id、created_at、updated_at（MySQL 支持 ON UPDATE CURRENT_TIMESTAMP 自动刷新）、deleted_at（或 is_deleted，用来软删除）。\n另外，自增主键出现 1、2、5 跳号是正常现象：事务回滚、唯一约束冲突失败、批量插入预分配的 ID 都不会回收。切忌把自增主键当作连续发票号，需要连续编号应单独设计发号器。',
  },
  {
   title:'自己动手写：为电商业务设计 4 张核心表',
   body:'根据需求补全下面的 DDL 骨架：users、products、orders、order_items。要求体现 1:N（用户-订单）、M:N（订单明细）以及下单价格快照与防重约束。',
   practice:{
    steps:[
     '思考每个表的主键、外键字段、唯一约束和金额快照字段。',
     '把代码复制到 SQL 操场，补全 TODO 后运行，检查全部建表语句无语法报错。',
    ],
    expect:'4 张表全部创建成功',
   },
   code:`CREATE TABLE users (
    id   BIGINT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(50) NOT NULL
);

-- TODO 1：建 products 表（含 id, sku 唯一, price_cent）
-- TODO 2：建 orders 表（含 id, order_no 唯一, user_id, total_cent, status）
-- TODO 3：建 order_items 表（含 id, order_id, product_id, qty, unit_price_cent，并对 order_id+product_id 建联合唯一索引）`,
   explain:[
    {at:'CREATE TABLE users (',to:');',text:'用户基础表已给出，作为关联起点。'},
    {at:'-- TODO 1：建 products 表（含 id, sku 唯一, price_cent）',to:'-- TODO 3：建 order_items 表（含 id, order_id, product_id, qty, unit_price_cent，并对 order_id+product_id 建联合唯一索引）',text:'按提示依次补全商品表、订单表和订单明细表。'},
   ],
   solution:{
    code:`CREATE TABLE products (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    sku        VARCHAR(32) NOT NULL UNIQUE,
    price_cent BIGINT NOT NULL
);

CREATE TABLE orders (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_no   VARCHAR(32) NOT NULL UNIQUE,
    user_id    BIGINT NOT NULL,
    total_cent BIGINT NOT NULL,
    status     TINYINT NOT NULL DEFAULT 0,
    INDEX idx_user_id (user_id)
);

CREATE TABLE order_items (
    id              BIGINT PRIMARY KEY AUTO_INCREMENT,
    order_id        BIGINT NOT NULL,
    product_id      BIGINT NOT NULL,
    qty             INT NOT NULL,
    unit_price_cent BIGINT NOT NULL,
    UNIQUE KEY uk_order_product (order_id, product_id)
);`,
    explain:[
     {at:'CREATE TABLE products (',to:');',text:'商品表：sku 唯一，价格以分为单位。'},
     {at:'CREATE TABLE orders (',to:'INDEX idx_user_id (user_id)',text:'订单表：通过逻辑外键 user_id 关联用户，并建立索引 idx_user_id 方便查“我的订单”。'},
     {at:'CREATE TABLE order_items (',to:'UNIQUE KEY uk_order_product (order_id, product_id)',text:'订单明细表：冗余下单瞬间的单价 unit_price_cent，并用联合唯一键防止同单同商品重复插两行。'},
    ],
   },
  },
 ],
 quiz:[
  {
   id:'db-modeling-1',
   q:'订单明细表 order_items 中，除了 product_id 和 qty，通常还要冗余存入 unit_price（当时单价），最主要的原因是？',
   options:['节省每行的存储空间','防止商品调价影响历史订单','替代商品表里的主键索引','让外键约束更快通过校验'],
   why:['多存一列会略微增加存储空间，不是为了省空间。','','价格字段不能替代主键索引。','这里一般也不用物理外键。'],
   answer:1,
   explain:'交易类表必须保留成交瞬间的价格、名称快照，否则后台改价会导致历史对账全乱。',
  },
  {
   id:'db-modeling-2',
   q:'用户和角色是“多对多”关系（一个用户有多个角色，一个角色分配给多个用户），标准建模方式是？',
   options:['在 users 表里存逗号分隔的 role_id','新建中间关联表 user_roles','在 roles 表里增加 10 个 user_id 列','只保留一张合并后的大宽表'],
   why:['逗号分隔无法有效建索引，也不能利用唯一约束防重。','','固定列数无法应对超过 10 个用户的情况。','合表会产生大量重复数据。'],
   answer:1,
   explain:'多对多关系通过拆出中间关联表（含 user_id、role_id 及联合唯一键）来表达。',
  },
  {
   id:'db-modeling-3',
   type:'multi',
   q:'高并发后端项目通常不用物理 FOREIGN KEY（外键约束），而是采用逻辑外键，主要考虑包括哪些？（多选）',
   options:['减少插入和更新时的额外锁检查','方便日后按业务拆库或分库分表','能提升批量导入和结构变更灵活性','数据库完全无法支持物理外键语法'],
   why:['','','','MySQL InnoDB 原生支持 FOREIGN KEY 语法，不用它是工程权衡而非语法不支持。'],
   answers:[0,1,2],
   explain:'逻辑外键降低锁冲突、解耦分库分表并提升变更效率，代价是要在代码里和对账脚本里保证引用完整。',
  },
  {
   id:'db-modeling-4',
   type:'judge',
   q:'如果用户表的文章简介字段（bio）非常长且列表页从不展示，把它拆分到 user_profiles（1:1 附表）能减少主表数据页占用的空间。',
   answer:true,
   explain:'主表行更窄后，每个 16KB 数据页能装下更多用户行，热点列表查询的缓存命中率更高。',
  },
  {
   id:'db-modeling-5',
   type:'fill',
   q:'为了防止同一用户重复收藏同一件商品，可在 favorites 表上建立 (user_id, product_id) 的 ____ 索引。',
   accepted:['唯一','联合唯一','UNIQUE','unique'],
   explain:'联合唯一索引约束两列组合不重复，同时允许单列各自重复。',
  },
  {
   id:'db-modeling-6',
   q:'发现自增主键从 101 直接跳到了 104，最合理的判断是？',
   options:['磁盘坏道导致数据丢失','事务回滚或插入冲突消耗了 ID','MySQL 主从同步发生了错乱','有人用 DELETE 清空了整张表'],
   why:['自增 ID 不回滚是正常引擎行为，和坏道无关。','','主从同步不会主动修改已有自增值跳号规律。','单条 DELETE 不影响下一个已分配或未分配的简单跳号。'],
   answer:1,
   explain:'InnoDB 自增锁在事务回滚、唯一键冲突、批量插入预分配时都不会回收已分配的 ID。',
  },
  {
   id:'db-modeling-7',
   type:'judge',
   q:'数据库设计只要严格遵守第三范式（3NF），任何字段都不应该冗余。',
   answer:false,
   explain:'范式是指导而非教条；交易快照、高频列表字段、计数冗余等反范式手段在工程中非常常见。',
  },
  {
   id:'db-modeling-8',
   type:'code',
   q:'请写一条建表 SQL，创建用户收藏表 favorites：包含自增 BIGINT 主键 id、非空 user_id（BIGINT）、非空 product_id（BIGINT）、非空 created_at（DATETIME），并添加联合唯一索引防止同一用户重复收藏同一商品。',
   code:`-- TODO: 创建收藏表 favorites
CREATE TABLE favorites (
    ...
);`,
   reference:`CREATE TABLE favorites (
    id         BIGINT PRIMARY KEY AUTO_INCREMENT,
    user_id    BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_user_product (user_id, product_id)
);`,
   points:[
    'id 为自增 BIGINT 主键',
    'user_id 与 product_id 为 BIGINT NOT NULL',
    'created_at 为 DATETIME NOT NULL',
    '建立 (user_id, product_id) 的 UNIQUE 约束',
   ],
   explain:'利用联合唯一索引从数据库层原子杜绝重复收藏。',
   interview:'q-bccf2c6308af43a2',
  },
 ],
};
