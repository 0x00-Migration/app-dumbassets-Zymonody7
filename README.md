# DumbAssets for Dopame OS

把 [DumbWareio/DumbAssets](https://github.com/DumbWareio/DumbAssets)（一个自托管的个人资产 / 保修管理应用）
迁移到 Dopame OS：同一个 Express 后端、同一套页面，改成随包运行；PIN 校验改成页面内完成
（本移植默认关闭），并补上总管可调用的 6 个功能和一个新功能。

## 原项目

- 地址：<https://github.com/DumbWareio/DumbAssets>
- 版本：v1.0.11（提交 `0868fe328fd1118a680fc3f2871f920c46f68976`）
- 许可证：GPL-3.0（见根目录 `LICENSE`，与原项目一致）
- 上游代码在 `upstream/`，已按 `patches/` 打好补丁；改动逐条列在 `patches/README.md`

## 改了什么

1. **后端随包运行**（`patches/01-server.patch`）
   - `DATA_DIR` 改用运行时提供的 `ACDE_APP_DATA`，数据写到应用私有目录，重启后仍在。
   - 基地址改为 `http://acde.local`，不再假设 `localhost:3000` 可从外部访问。
   - 静态文件、图片 / 收据 / 说明书目录全部改成 `__dirname` 绝对路径，因为
     `backend.files` 会把它们复制到打包后的后端目录。
   - 关闭 PWA 清单生成：Dopame 没有 Service Worker，清单也无处可写；
     页面里注册 Service Worker 的代码一并去掉。
   - PIN 默认关闭（单用户应用装好即用），仍可用 `DUMBASSETS_PIN` 启用。
2. **页面内 PIN 解锁**（`patches/02`–`07`）
   - Dopame 的一个窗口只保留一个文档：`location.href` 跳到 `/login` 会开新的
     cookie 罐，`/verify-pin` 刚设置的会话 cookie 会丢。因此把 PIN 表单放进
     `index.html` 的覆盖层，在**同一个文档**里调 `/verify-pin` 解锁，解锁后再初始化仪表盘。
   - 后端因此把 `/` 和前端模块（`script.js`、`managers/`、`helpers/`、`src/` 等）列为
     免鉴权——它们只是代码，资产与上传文件仍走鉴权。
   - 新增 `GET /api/auth-status`，页面用它判断是否已登录；`/verify-pin` 统一回 JSON。
   - 客户端 401 处理从 `location.href` 跳转改成就地弹出覆盖层。
3. **总管功能**（`patches/08-actions-js.patch`，`index.html` 挂上脚本的改动在 `02`）
   - `acde.config.jsonc` 声明 6 个功能，处理函数在 `upstream/public/actions.js`。
4. **照片上传兜底**（`patches/01-server.patch`）
   - Dopame 的文件选择器给出的 `File` 可能没有 MIME 类型（按扩展名无法嗅探），
     上传接口现在从扩展名兜底判断图片；上传错误也改成 JSON 响应，页面不再解析 HTML 报错。
5. **前端模块本地化**（不在补丁里，见 `patches/README.md`）
   - 复制 `src/` 到 `public/src/`、`chart.js` 的 UMD 构建到 `public/js/chart.js`：
     Dopame 只从包内文件加载 ES 模块。

## 服务

- **随包带的**：DumbAssets 自己的 Express 后端（`upstream/server.js`，由 acdev 打包成单个文件）。
  它在 Dopame 上没有 TCP 端口：`listen(3000)` 被 acdev 接管成 AF_UNIX 套接字，页面用同源的
  相对地址 `fetch('/api/…')` 访问。`acde.config.jsonc` 里的 `port: 3000` 只是它向 Express
  声明的端口，本机其他程序连不上。
- **现场安装的**：无。没有数据库、消息队列或需要单独安装的服务；数据是 `ACDE_APP_DATA`
  下的 JSON 文件（`Assets.json`、`SubAssets.json`）和图片目录。
- **PIN**：本移植默认关闭（Dopame 上是单用户应用，装好即用，总管也能直接调用功能）。
  后端仍从环境变量 `DUMBASSETS_PIN` 读取 PIN（在直接启动后端、能设置环境变量的场合生效；
  `acdev dev` 不向应用后端透传环境变量）。启用后页面显示 PIN 覆盖层，在同一个文档里校验，
  不会因为跳转丢掉会话。PIN 只保护页面与 API，不加密磁盘上的数据。

## 核心功能怎么验

在项目目录运行 `acdev dev`，或安装构建好的包后打开 DumbAssets 窗口。

1. **打开**：窗口直接进入仪表盘（本移植默认不启用 PIN）。若后端配置了 `DUMBASSETS_PIN`，
   页面先显示 “Enter PIN”，依次输入对应位数的 PIN 后进入仪表盘；输错会提示剩余次数。
2. **新增资产**：点 **Add Asset**，填名称 `Test Laptop`、厂商 `Apple`、型号 `MacBook Pro 14`、
   序列号 `SN-E2E-001`、价格 `2499`，标签输入 `laptop` 后回车，点 **Save**。
   左侧列表出现该资产，右侧显示详情和标签。
3. **组件**：选中资产后点 **+ Add Component**，填 `M3 Max`，点 **Save**，
   组件出现在 “Components” 下。
4. **搜索 / 标签**：在 “Search assets...” 输入 `MacBook`，列表只剩该资产；
   输入不匹配的内容，列表为空；点标签 `laptop` 也可筛选。
5. **照片上传**：打开资产的 **Edit**，在 Photo 区域选择一张 PNG，预览出现后 **Save**，
   详情页显示图片；图片文件落在 `ACDE_APP_DATA/Images/`，重启后仍在。
6. **重启后数据仍在**：关闭窗口再打开（或 `acdev dev` 重启），资产、组件、标签、照片都在。

`acdev test` 里的两个端到端用例覆盖了 1–5 和标签总览；第 6 条（重启后数据仍在）
是手动验证的：`acdev dev` 重启后 `Assets.json` / `SubAssets.json` 与 `Images/` 仍在
`ACDE_APP_DATA` 下，页面重新读出同样的资产。

## 新功能

- **标签总览**（`patches/09-tag-summary.patch`）：侧栏资产列表下方显示每个标签和对应资产数，
  按资产数从多到少排列；点一个标签，它就成为当前搜索条件。
  验证：新建带 `laptop` 标签的资产后，左下 “TAGS” 出现 `laptop (1)`，点击后搜索框变为
  `laptop`，列表只剩该资产。`acdev test` 的第一个用例覆盖了它。

## 总管

- **总管能操作**（界面语义）：
  - PIN 输入框有 `aria-label="PIN digit 1"` … `"PIN digit 4"`，可按名字逐个填写；
  - 头部与表单按钮都有可读名称（`Add Asset`、`Import Assets`、`Go to Dashboard`、
    `Settings`、`Toggle theme`、`Save`、`Edit`、`Delete`、`+ Add Component` 等），
    搜索框、资产名称、厂商、型号、序列号、价格、标签等输入框均可按标签或占位符定位。
  - 用 `acdev inspect` / `acdev act` 或无障碍树可以直接完成“新建资产 → 加组件 →
    搜索 → 上传照片”的完整流程（启用 PIN 时先按名字填四位 PIN 解锁）。
- **总管能调用**（`acde.config.jsonc` 的 `actions`，处理函数在 `upstream/public/actions.js`）：
  - `search_assets`：按自由文本和标签搜索资产，返回数量与摘要；
  - `get_asset`：按 id 取资产详情和组件列表；
  - `create_asset`：新建资产（名称必填，厂商 / 型号 / 序列号 / 价格 / 备注 / 标签可选）；
  - `add_component`：给资产加组件；
  - `add_tag`：给资产加标签；
  - `attach_photo`：从 http(s) 图片地址下载并挂到资产上。
  - 本地调试：`acdev action dumbassets search_assets '{"query":"MacBook"}'`

## AI 工具

- 使用 **Claude Code**（Anthropic 的命令行编码代理）完成迁移、补丁与端到端测试。
- 使用 **acdev** 提供的技能文档与命令（`acdev dev`、`inspect`、`act`、`eval`、`network`、
  `console`、`test`、`check`、`build`）来运行、观察和验收应用。

## 已知限制

- 没有 Service Worker / PWA 离线缓存（Dopame 不支持 Service Worker）。
- 保修到期的 Apprise 通知需要用户在 Settings 里配置外部 Apprise 地址；未配置时不发通知。
- 导入 Excel 的功能保留，但本轮验收未覆盖。
