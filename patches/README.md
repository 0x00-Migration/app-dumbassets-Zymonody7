# 对原项目 v1.0.11 的改动

这些补丁以 DumbAssets v1.0.11（提交 `0868fe328fd1118a680fc3f2871f920c46f68976`）为基准，
`patch -p1` 从 `upstream/` 目录应用即可重现当前工作树：

```sh
cd upstream
for p in ../patches/*.patch; do patch -p1 < "$p"; done
```

当前仓库里的 `upstream/` **已经打好这些补丁**，构建时不需要再应用一次。
`01`–`09` 为初始迁移补丁，`10-dopame-enhancements.patch` 为在当前已打好补丁的 `upstream/` 上叠加的增量补丁。

| 补丁 | 改了什么 |
| --- | --- |
| `01-server.patch` | 后端适配 Dopame：`ACDE_APP_DATA` 数据目录、`http://acde.local` 基地址、`backend.files` 复制后的绝对路径、关闭 Service Worker 清单生成、页面内 PIN 网关所需的路由与静态白名单、上传 MIME 兜底、上传错误改为 JSON |
| `02-index-html.patch` | 在 `index.html` 加 PIN 覆盖层（同文档解锁）和 `pin-gate.js`、`actions.js` 两个脚本 |
| `03-script-js.patch` | 未解锁时不初始化仪表盘，解锁后再初始化 |
| `04-global-handlers.patch` | 401 不再 `location.href` 跳转（导航会丢会话），改为就地弹出 PIN 覆盖层 |
| `05-login-html.patch` | PIN 输入框加 `aria-label`；`/login` 仅作为普通浏览器的回退路径 |
| `06-styles.patch` | 覆盖层与锁定状态的样式 |
| `07-pin-gate-js.patch` | 新增 `public/pin-gate.js`：同文档 PIN 解锁 |
| `08-actions-js.patch` | 新增 `public/actions.js`：总管可调用功能 |
| `09-tag-summary.patch` | 侧栏“标签总览”功能 |
| `10-dopame-enhancements.patch` | 增量完善：默认 PIN `1234` 与 `settings.json` 持久化、冷启动 `X-DumbAssets-Action: 1` 鉴权直通、PDF/说明书上传 MIME 扩展名兜底、页面内 `#confirmDialog` 与 toast 替换全部 `confirm()`/`alert()`、3 个新功能（资产组合摘要与保修预警栏、一键复制资产、CSV/JSON 导出）及 3 个总管动作（`attach_receipt`、`duplicate_asset`、`export_assets`） |

## 不在补丁里的两处生成物

Dopame 的页面只能从**包内文件**加载 ES 模块，`script.js` 又用 `/src/services/...`
这样的绝对路径导入，因此把上游的 `src/` 同步复制到 `public/src/`，并把
`chart.js` 的 UMD 构建（`node_modules/chart.js/dist/chart.umd.js`）复制为
`public/js/chart.js`。同步命令：

```sh
rm -rf upstream/public/src && cp -R upstream/src upstream/public/src
cp node_modules/chart.js/dist/chart.umd.js upstream/public/js/chart.js
```
