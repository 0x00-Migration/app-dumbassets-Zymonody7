# DumbAssets for Dopame OS

把 [DumbWareio/DumbAssets](https://github.com/DumbWareio/DumbAssets)（一个自托管的个人资产 / 保修管理应用）
迁移到 Dopame OS：同一个 Express 后端、同一套页面，随包运行；支持默认 PIN `1234` 页面内解锁、
页面内确认弹窗（替代原生 `confirm()` / `alert()`）、PDF 收据与图片上传兜底、
4 个新功能，以及供总管调用的 9 个语义化动作。

## 原项目

- 地址：<https://github.com/DumbWareio/DumbAssets>
- 版本：v1.0.11（提交 `0868fe328fd1118a680fc3f2871f920c46f68976`）
- 许可证：GPL-3.0（见根目录 `LICENSE`，与原项目一致）
- 上游代码在 `upstream/`，改动记录在 `patches/` 与 `patches/README.md`

## 改了什么

1. **后端随包运行**
   - `DATA_DIR` 使用运行时提供的 `ACDE_APP_DATA`，数据与上传文件写入应用私有目录，重启后持久化保留。
   - 基地址为 `http://acde.local`，静态资源、图片 / 收据 / 说明书目录全部基于 `__dirname` 与 `DATA_DIR`。
   - 关闭 PWA 清单生成与 Service Worker 注册（Dopame 不支持 Service Worker）。
2. **默认 PIN `1234` + 设置持久化 + 冷启动动作直通**
   - `getActivePin()` 按优先级读取：`DUMBASSETS_PIN` 环境变量（允许设为空字符串禁用或测试覆盖） → `DATA_DIR/settings.json` 中的 `security.pin` → 默认值 `'1234'`。
   - `GET /api/settings` 返回 `pinConfigured`（不暴露原始 PIN），`POST /api/settings` 在提供 `security.pin` 时持久化到 `DATA_DIR/settings.json`，同时保留现有通知与界面设置。
   - `public/actions.js` 在请求头携带 `X-DumbAssets-Action: 1`，使已批准的总管 AI 动作在应用冷启动尚未输入 UI PIN 时也能正常调用后端接口；未携带该请求头且无会话 / PIN Cookie 的普通浏览器 API 请求仍返回 `401`。
3. **页面内 PIN 解锁与页面内确认弹窗**
   - Dopame 单文档窗口中跳转 `/login` 会丢失会话 Cookie，因此由 `public/pin-gate.js` 在 `index.html` 内就地展示 PIN 覆盖层并调用 `/verify-pin` 解锁。
   - Dopame 中 `window.confirm()` 恒返回 `false`、`prompt()` 返回 `null`：现已在 `index.html` 与 `managers/globalHandlers.js` 实现 `#confirmDialog` 与 `showConfirmDialog()`，替换全部 6 处 `confirm()`（删除资产、删除组件、删除上传预览与已有附件），并将全部 `alert()` 替换为 `globalThis.toaster.show()`。
4. **图片 / PDF 收据 / 说明书上传兜底**
   - Dopame 文件选择器传来的 `File` 可能缺少 MIME 类型或为 `application/octet-stream`。服务端（`uploadImage`、`uploadReceipt`、`uploadManual`）与客户端（`validateFileType`）均已增加基于扩展名（`.pdf`、常见图片扩展名、`.doc/.docx/.md/.txt`）的兜底判断。
5. **前端模块本地化**
   - 保持 `upstream/src/services/` 与 `upstream/public/src/services/` 一致，本地化 `public/js/chart.js`，满足 Dopame 仅从包内加载 ES 模块的要求。

## 服务

- **随包带的**：DumbAssets Express 后端（`upstream/server.js`，由 `acdev` 打包）。在 Dopame 上 `listen(3000)` 经由 AF_UNIX 套接字提供同源访问（`/api/...`），本机其他进程无法通过 TCP 端口直连。
- **现场安装的**：无。不依赖外部数据库或消息队列；数据保存在 `ACDE_APP_DATA` 下的 `Assets.json`、`SubAssets.json`、`config.json`、`settings.json` 及 `Images/`、`Receipts/`、`Manuals/` 目录。

## 核心功能怎么验

在项目目录运行 `acdev dev` 或 `acdev test`，或安装构建产物后打开 DumbAssets 窗口：

1. **PIN 解锁（默认 `1234`）**：首次打开显示 “Enter PIN”，输入错误 PIN（如 `0000`）提示错误与剩余次数；依次输入 `1234` 后解锁进入仪表盘。
2. **新增与复制 / 删除资产**：点 **Add Asset**，填名称 `Test Laptop`、厂商 `Apple`、型号 `MacBook Pro 14`、序列号 `SN-E2E-001`、价格 `2499`、15 天后到期的保修日期、标签 `laptop` 后回车，点 **Save**；左侧列表与右侧详情正确显示。
3. **组件增删（含页面内确认弹窗）**：选中资产后点 **+ Add Component**，填 `M3 Max` 并 **Save**；点击组件删除按钮弹出 `#confirmDialog`，点 **Confirm** 后组件被删除。
4. **搜索与文件上传（图片 + PDF 收据）**：在 “Search assets...” 输入 `MacBook` 可命中，输入 `nothing-matches` 为空；在 **Edit** 中同时上传 PNG 图片与 PDF 收据并 **Save**，详情页同时显示图片（`/Images/`）与收据（`/Receipts/`）。
5. **重启后数据仍在**：执行 `acdev stop` 后重新 `acdev dev --headless`，此前创建的资产与附件依然存在（`search_assets` 可检索到重启前创建的记录）。

## 新功能（4 项）

1. **标签总览（`#tagSummary`）**：侧栏资产列表下方按资产数降序展示全部标签，点击标签芯片即可按该标签筛选。
   - 验证：创建带 `laptop` 标签的资产后，左下出现 `laptop (1)`，点击后搜索框填入 `laptop` 且列表仅显示对应资产。
2. **资产组合摘要与保修预警栏（`#portfolioSummary`）**：侧栏顶部实时统计资产总数（`Assets: N`）与资产+组件总价值（`Value: $...`），并提供可点击筛选芯片 `Expiring Soon (K)`（30 天内到期）与 `Expired (M)`（已过期），带 `aria-pressed` 状态，再次点击或点清空筛选按钮恢复。
   - 验证：创建 15 天后保修到期的资产后，摘要栏显示 `Assets: 1` 与 `Expiring Soon (1)`，点击可切换筛选。
3. **一键复制资产（`Duplicate`）**：主资产详情右上角操作区新增 **Duplicate** 按钮，克隆规格、保修、标签与维护事件（名称追加 ` (Copy)`，清空序列号与附件），创建后自动选中并跳转至新资产。
   - 验证：点击 **Duplicate**，立即生成并选中 `Test Laptop (Copy)`，侧栏资产数增至 2。
4. **导出资产 CSV & JSON（`Export CSV` / `/api/export/csv` / `/api/export/json`）**：后端新增 RFC-4180 转义的 `GET /api/export/csv` 与 `GET /api/export/json`，侧栏提供 **Export CSV** 按钮一键下载并弹出 Toast 提示。
   - 验证：点击 **Export CSV** 弹出 `Assets exported to CSV!` 提示，请求 `/api/export/csv` 返回 `200 text/csv` 且包含全部资产与组件字段。

## 总管

- **总管能操作（界面语义）**：
  - PIN 输入框具备 `aria-label="PIN digit 1"` … `"PIN digit 4"`；
  - 操作按钮均具备明确的文本或 `aria-label`（`Add Asset`、`Import Assets`、`Export CSV`、`Sort by name`、`Sort by warranty expiration`、`Clear all filters`、`Copy Link`、`Duplicate`、`Edit`、`Delete`、`+ Add Component`、`Confirm`、`Cancel` 等）。
- **总管能调用（`acde.config.jsonc` `actions` + `upstream/public/actions.js`，共 9 个动作）**：
  - `search_assets`：按关键词与标签检索资产及组件数量；
  - `get_asset`：按 `assetId` 获取完整资产与组件详情；
  - `create_asset`：创建资产；
  - `add_component`：为资产添加组件；
  - `add_tag`：为资产追加标签；
  - `attach_photo`：从 http(s) URL 下载图片并挂到资产；
  - `attach_receipt`：从 http(s) URL 下载 PDF 或图片收据并挂到资产；
  - `duplicate_asset`：基于源资产复制新资产；
  - `export_assets`：导出全部资产与组件（支持 `json` 或 `csv`）。
  - 冷启动验证：在尚未解锁 UI PIN 时即可通过 `acdev action dumbassets create_asset ...`、`search_assets`、`export_assets` 直接调用成功，并在 UI 解锁或触发 `__dumbassetsRefresh` 后同步刷新界面。

## AI 工具

- **Claude Code** 与 **Gemini / Antigravity**：用于代码迁移、功能开发、补丁整理与排查。
- **acdev CLI**：使用 `acdev check`、`acdev build`、`acdev test`、`acdev dev --headless`、`acdev action`、`acdev inspect`、`acdev eval`、`acdev console` 完成端到端验收。

## 已知限制

- 不支持 Service Worker / PWA 离线缓存（Dopame OS 运行时无 Service Worker）。
- 保修到期的 Apprise 外部通知需要用户在配置中提供可访问的 Apprise 服务地址，未配置时不发送外部通知。
- PIN 保护用于页面与 API 访问控制，不会对磁盘上的 JSON 与上传文件进行静态加密。
- Excel / CSV 批量导入（`Import Assets`）保留了上游实现，但本轮端到端测试主要覆盖单个资产、组件、复制、导出与图片/PDF 收据上传，未专门针对 Excel 导入文件编写 E2E 用例。
