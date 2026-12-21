# 山水卷 · 互动叙事引擎

原生 JavaScript + JSON 数据的静态互动叙事项目，无构建步骤、无后端依赖。
当前唯一可玩篇目：

> **苏轼篇《苏东坡的美食地图》**——一蓑烟雨，半世行旅，人间有味。
> 入口：`index.html?campaign=sushi`（默认篇目同为 sushi，存档键 `sushi.v1`）。

后续预留四篇：陆游、林洪、范成大、杨万里。注册表中仅占 `planned` 卡片，
**不含任何章节、诗文、菜单或诗句内容**，点击禁用，不产生路由与 404。

---

## 一、本地运行

```bash
python3 -m http.server 8123
# 浏览器打开 http://127.0.0.1:8123/?campaign=sushi
```

纯静态托管（GitHub Pages 等）可直接部署仓库根目录，`CNAME` 已配置自定义域名。

---

## 二、新增 / 加固的框架能力

### 1. 篇目注册表 `data/campaigns/index.json`

“择一卷，入一生”的唯一数据源。篇目库界面由该文件渲染：

- `status: "playable"`：卡片可进入；
- `status: "planned"`：显示“筹备中”，禁用点击，不触发路由；
- 每张卡含 `id / name / title / blurb / meta / quote / coverImage / status`。

每篇独立命名空间，互不串档：

| 资源 | 规则 |
| --- | --- |
| 数据目录 | `data/campaigns/<id>/` |
| 存档键 | `<id>.v1`（设置键 `<id>.v1.settings`） |
| 路由 | `?campaign=<id>` |
| 地图 / 主角 / 结局顺序 / 食货志 | 全部读各自 manifest 与数据，不跨篇共享 |

### 2. 五问定籍迁移到 `manifest.origin`

五问四选项、即时增益、结尾三维总览、“以此刻入宋”按钮，全部由篇目自己的
`manifest.json -> origin.questions` 提供。引擎不内置任何篇目的题目。

三维与上下限（`js/state.js`）：`ti` 体魄 0–120（初始 30）、
`qian` 财力 0–240（初始 40）、`shiming` 诗名 0–120（初始 0）。
所有增减自动 clamp，扣费在分支按钮上即时可见。

### 3. 食货志 foods 系统（核心新增）

- 数据：`data/campaigns/<id>/foods.json`，由 `manifest.files.foods` 注册。
- 三态：**未录**（仅线索/剪影）、**已录**（出处完整条目）、
  **已尝**（在剧情中发生过 `bought/cooked/tasted/shared` 事件）。
  仅在诗文中读到只算“已录”，不会自动“已尝”。
- 存档新增：
  - `state.foods: string[]`：已录条目 id；
  - `state.foodLog: {foodId, chapterId, pageId, action, choice, at}[]`：事件流水。
- API：
  - `State.collect('food', id)`：首次录入，应用 `food.reward.stats` 并写 `seen` 日志；
  - `State.apply({ food: { id, action } })`：叙事事件，自动录入 + 去重日志 +
    `food.eventRewards[action]` 一次性小奖；
  - `State.foodRate()`：`foods.length / Data.foods.length`，**独立于**
    `State.collectRate()`（后者仍只算 诗文＋诗境＋诗魂，避免旧结局比例失真）；
  - `State.meets(cond)` 新增 `cond.foods`（食货条目数量门槛）。
- 地图「食单图层」：按地点聚合，显示 `已录/总数` 药片；未解锁不显示菜名，
  只显示地点与“待访”；开关状态存 `<id>.v1.settings.mapFoodLayer`（本地设置，
  不写入剧情存档）。
- 食货志详情含：分类、年代季节、地点、人物/共食者、食材与做法边界、
  文献出处（`source.work/quote/locator/edition/evidenceType`）、
  `certainty` 证据层级、游戏复原标记、相关诗文/支线/地图跳转与事件日志。

### 4. 其他去硬编码改造

- 默认篇目、存档兜底、封面字段（标题/副题/题句/封面图/页脚）全部 manifest 化；
  无 `coverImage` 时使用中性水墨留白，不显示任何旧人物。
- 地点字段统一为 `place.hist`（历史地名）/ `place.modern`（今名），
  已删除 `place.tang` 兼容别名，`book.js / map.js / tools.js / main.js / games.js`
  全部改读 `.hist`。
- 地图底图、宽高、来源名称与链接均来自 `manifest.map`（`src/width/height/
  sourceName/sourceUrl/routes`），无来源时隐藏来源行。
- 开场曲来自 `manifest.introTracks`；为空不自动播放；音频条目已清除旧篇专属曲。
- 舆图小游戏（古今地名连连看等）不再内置唐代“六道”；拼图政区来自
  `manifest.games.puzzleRegions`；地名册缺省由 `places` 自动派生。
- 引擎不允许出现 `if (id === 'xxx')` 的篇目分支；篇目差异只能通过 manifest 与数据表达。

---

## 三、新篇接入契约（无需改动引擎）

新增 `data/campaigns/<id>/` 并在 `data/campaigns/index.json` 注册即可。
必须提供：

1. **`manifest.json`**：`id`（与目录、注册表一致）、`name/title`、`storageKey: "<id>.v1"`、
   `dynasty`、`protagonists`、`startWho`、`coverTitle {leadA, join, leadB, tail}`、
   封面与文案字段、`introTracks`、`endingOrder`、`endingCompanions`、
   `origin`（五问定籍）、`map`（底图/尺寸/来源/routes）、`games`（可选）、
   `volumes` 与 `files` 映射。
2. **卷章文件**：`files` 中每个卷键指向 `{ "chapters": [...] }`；
   章含 `id/volume/no/title/era/date/place/pages`，页含 `id/text`，
   `next` 支持具体页 id、`#end`（本章终）、`#stay`（原地刷新）。
3. **`branches.json`**：分支为独立对象，挂在已存在的 `chapter/page` 上，
   支持 `cond`（`ti/qian/shiming/collect/foods/realms/flags/anyFlags/favor`）、
   `effect`（三维、`favor`、`flags/unsetFlags`、`collect`、`items`、单个 `food` 事件）、
   `reply/flagText/next`。
4. **`places.json`**：每地含 `id/hist/modern`、路/府州军、山川水路物产、
   相关人物诗文事件、`map.x/map.y`（与底图同一归一化投影）、解锁章节、
   交互内容、资料来源与确定性说明。
5. **`poems.json`**：每篇含 `id/title/author/dynasty/type(诗/词/赋/文)/text/plain/
   source/certainty/place/date/background/comment/edition`。
6. **`foods.json`**：字段见上文“食货志”；每条必须带 `source` 与 `certainty`。
7. **`realms.json`**（诗境）：6–8 张意象卡、含 `"card":"*"` 通用台词的 dialogue、
   `music.base/cards`、首次 `reward`（poem/realm/soul/stats/item/food）。
8. **`sidequests.json`**：`{ items: [...], sidequests: [...] }`；
   支线含 `trigger/可选 gate+gateText/三段 chapters（每段两选择）/flag/rewards`，
   `rewards` 中的物品名必须能在同文件 `items[].name` 找到。
9. **`endings.json`**：结局按 `manifest.endingOrder` 顺序取首个 `cond` 满足者；
   最后一条只要求 `main_done`，作为永不失败的兜底。
10. **`people.json` 与 `portraits.json`**：人物资料与立绘阶段变体；
    立绘阶段通过 `portraits.chapters` 映射到具体 chapter id。

引擎侧只通过 manifest 与上述数据读取，不写篇目专属分支。

### 预留四篇的时空边界（不得互相混用，也不得提前写其内容）

- **陆游篇**：南宋，山阴、蜀中、临安一线；以《剑南诗稿》饮食诗与行旅为主。
- **林洪篇**：南宋，以《山家清供》成书与山居饮食为主线，天然适合食谱型玩法。
- **范成大篇**：南宋，石湖、吴郡、桂林、成都；以《四时田园杂兴》《吴郡志》
  《桂海虞衡志》的田园与风物为主。
- **杨万里篇**：南宋，吉州、临安、建康一路；以“诚斋体”日常清趣与蔬食茶事为主。

苏轼篇不得提前写入这四人的故事、菜单或诗句；四篇也不得让苏轼作为在场角色
（可在追述中提及）。

---

## 四、苏轼篇内容与史实争议处理

首版：四卷十六章＋终章，87 个叙事页；28 篇诗/词/赋/文、21 处地点、
10 处诗境、10 条支线、23 条食货、6 个结局、60 个分支。

证据层级（食货与诗文共用 `certainty`）：**确证 / 一说 / 争议 / 宋人笔记 / 后世传说**。
主要争议与边界：

- **黄州赤壁**：黄州赤鼻矶是苏轼游观与历史想象之地；词中明言“人道是，三国周郎赤壁”，
  不断言其为三国赤壁古战场（古战场主流说法在今赤壁市一带）。
- **《猪肉颂》与东坡肉**：《猪肉颂》的著作权与流传存在争议，标“争议/传为苏轼作”；
  今日“东坡肉”“东坡饼”是后世（杭州、黄州等地）层累形成的名菜，单列入
  “后世回响”，不写成苏轼一次发明并当场得名。
- **惠州荔枝**：“日啖荔枝三百颗”是文学夸张，不是每日定量，不做 300 颗数值机制，
  也不宣传养生药效。
- **食蚝**：传世食蚝文字带谐谑笔调，出处与文本层次归入“宋人笔记”，
  不作严肃史实断言；苏过在材料中的位置（随侍、可能共同参与）按传世文本标注。
- **玉糁羹**：分清“苏过以山芋作羹（制）”与“苏轼品尝并题咏（食）”，
  不写成苏轼发明菜谱。
- **《惠崇春江晚景》**：题画诗。蒌蒿、芦芽、河豚是画中/想象的时令风物，
  不计为苏轼亲食河豚。
- **《赠刘景文》橙橘**：寄赠诗中的秋冬物产，不自动记为“已尝”。
- **徐州“敲门试问野人家”**：词中只到“试问”，是否饮下无明文；
  食货志严格记“已录”，剧情中补写的一盏茶在叙事层标注为补白。
- **嘉祐二年琼林宴**：仅作科举与新进士群体背景；菜单无据则留空，
  不安排欧阳修与苏轼同桌食某菜。
- **汴京果子与州桥夜市**：据《东京梦华录》条目核名，但该书是北宋后期（南渡后追忆）
  材料，不能据此证明嘉祐年间苏轼样样吃过，条目标注时代差。
- **三白饭（皛饭）**：苏轼与刘攽轶事，追至宋人笔记原书原条，标“宋人笔记”。
- **滁州太守宴**：据欧阳修《醉翁亭记》记溪鱼、酿泉酒、山肴野蔌，
  属欧阳修，不写成苏轼出席。
- **《山家清供》**：南宋林洪所著，晚于苏轼，只入“宋代食风附编”，
  不让北宋苏轼提前体验。
- **乌台诗案**：克制处理，不游戏化酷刑；王安石、司马光、章惇不写成脸谱反派，
  新法、旧法与元祐党争落到役法、青苗、水利、赈灾与民生制度层面。
- **结局史实**：1101 年苏轼卒于常州，不可被属性或选择改写；
  选择只影响资源、见闻、关系、诗文食单收集与对事件的理解。
- **路线绘制**：可考路线画实线；只能确定起讫点的画虚线并注“路线示意”。
  底图为原创重绘的北宋 1038 年形势（参考 `jiangshan-map` 与《中国历史地图集》），
  地图页提供可点击来源与重绘说明；历史地图集与论文仅作研究依据，不扫描热链无权素材。

---

## 五、目录结构

```
index.html              屏幕结构 / 抽屉 / 弹窗 / 诗意卡导出
css/                    app.css、ink.css 等框架样式
js/
  data.js               manifest+files 加载、索引、地名册派生
  state.js              存档、三维 clamp、collect/apply/meets、foodRate、结局判定
  book.js               章节翻页、分支、诗境/支线入口、立绘阶段
  map.js                北宋舆图、路线层、缩放、食单图层
  realm.js              诗境抽卡/对谈/首奖/重游
  tools.js              行囊、诗囊（体裁筛选）、食货志、支线、结局图鉴
  games.js / audio.js / ui.js / feedback.js / ending.js / main.js
data/campaigns/
  index.json            篇目注册表（唯一篇目库数据源）
  sushi/                苏轼篇全部数据（manifest + 12 个数据文件 + chapters/）
assets/                 ui 图标、通用音乐、字体、水墨、苏轼篇地图/封面/立绘
```

存档与设置均在浏览器 `localStorage`，清除浏览器数据即重置；不写入任何后端。
