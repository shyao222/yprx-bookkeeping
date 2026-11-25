# yprx App — 开发说明（给 AI / 自己看）

## 技术栈

- Expo SDK 58 / React Native 0.88 / TypeScript（strict）
- 单机存储：AsyncStorage（`jz:data:v1`），无后端
- 应用标识：名称 `yprx`、包名 `com.shouhua.yprx`、scheme `yprx`；本地存储键沿用 `jz:*` 以免丢数据
- 图表：`react-native-svg` 手写环形图 + View 柱状图
- 图标：`@expo/vector-icons`（Ionicons）
- 导航：不用路由库，`App.tsx` 里用 state 切 Tab / 子页面

## 目录

```
App.tsx              Tab 容器（记账/统计/资产/我的）、记账弹层、撤销提示
index.ts             registerRootComponent
src/types.ts         数据模型（Account / Category / Txn / Settings）
src/seed.ts          默认分类、账户、子分类图标、配色
src/utils.ts         金额（分）、日期、分类层级、统计、CSV
src/store.tsx        全局状态、持久化、迁移、每日快照
src/import/csv.ts    CSV 解析、表头识别、字段映射、去重（纯函数，可单测）
src/ui.tsx           主题 Context + Card/Segmented/TxnRow 等
src/EntrySheet.tsx   记一笔 / 编辑 / 转账
src/screens/         Ledger / Stats / Assets / Manage / Me / Import
scripts/shot.ps1     重启 App + 截图
scripts/logs.ps1     崩溃与 JS 错误
scripts/test-import.ts  CSV 导入解析与去重测试
.github/workflows/   推送自动构建 APK
```

## 命令

```powershell
cd D:\shouhua\jizhang\yprx-app
npx expo start                 # 启动 Metro（改代码热更新）
npx tsc --noEmit               # 类型检查
node scripts/test-import.ts      # CSV 导入解析/去重测试（用 node 直接跑 TS）
powershell -ExecutionPolicy Bypass -File scripts/shot.ps1 -Launch
powershell -ExecutionPolicy Bypass -File scripts/logs.ps1
```

## 设备连接

USB 在这台机器上会掉线，已切换为无线 adb：

```powershell
adb connect 192.168.31.172:5555
adb reverse tcp:8081 tcp:8081
```

手机重启或断开后，需要重新 `adb tcpip 5555`（要先用 USB 连一次）。
IP 变了就改 `scripts/shot.ps1` 里的 `-Device` 参数。

## 调试闭环

1. 改代码
2. `npx tsc --noEmit`
3. `powershell -File scripts/shot.ps1 -Launch`（重启 Expo Go 并截图到 `tmp/shot.png`）
4. 读截图 + `scripts/logs.ps1` 的输出
5. 重复

定位点击坐标：`adb shell uiautomator dump /sdcard/ui.xml`，pull 下来看 `bounds`，比按截图比例估算准。

## 数据模型约定

- 分类两级：`Category.parentId` 为空是父分类；子分类只挂在父分类下，不支持三级。
- 记账只存叶子分类 id（父分类本身有子分类时不再可选）。
- 统计按 `rootOf()` 聚合，子分类只做明细展示。
- 删除父分类会连同子分类一起删除/归档。
- 金额一律整数「分」，禁止浮点元。
- 时间一律 ISO 字符串，展示时再格式化。
- 数据结构变更必须：改 `types.ts` 的 `version`、在 `store.tsx` 的 `migrate()` 里加一档迁移。

## 约定

- 颜色只从 `theme.ts` 取；`EntrySheet` 里还有两处历史硬编码（标签灰、分割线）。
- 新增页面用 `Screen` + `Header`，不要自己处理安全区。
- 列表项点击用 `TxnRow`，不要重复写样式。

## 已知限制

- 账户不能拖拽排序。
- 导出走系统分享面板（文本），不是文件。
- 只支持 CNY 显示，多币种是 P1。
- 未接后端，换机靠导出/导入 JSON。
- 账单导入只支持 UTF-8 的 CSV：微信导出的 xlsx、支付宝 GBK 编码的 CSV 需要先转成 UTF-8 CSV。
- CSV 里的转账行会被跳过（格式里只有一个账户列），需要手动补记。
