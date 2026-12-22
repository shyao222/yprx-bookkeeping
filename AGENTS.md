# yprx App — 开发说明（给 AI / 自己看）

## 技术栈

- Expo SDK 58 / React Native 0.88 / TypeScript（strict）
- 单机存储：AsyncStorage（`jz:data:v1`），无后端
- 应用标识：显示名 `一贫如洗`、包名 `com.shouhua.yprx`、scheme `yprx`；本地存储键沿用 `jz:*` 以免丢数据
- 图标：`design/yprx-icon-wash` 导出到 `assets/`（自适应图标前景 + `#1C1E24` 底色）
- 图表：`react-native-svg` 手写环形图 + View 柱状图
- 组件图标：`@expo/vector-icons`（Ionicons）
- 磨砂：`expo-blur`（Android 用 `blurMethod="dimezisBlurViewSdk31Plus"` + `BlurTargetView`）
- 文件分享：`expo-sharing`（导出 JSON 走「写缓存文件 + 分享」，避免大文本触发 Intent 大小限制）
- 导航：不用路由库，`App.tsx` 里用 state 切 Tab；子页面是栈（`SubKey[]`），返回键逐级退

## 目录

```
App.tsx              底部磨砂导航（账本 / 资产 / 统计 + 圆形新增）、子页面返回栈、账户详情、记账弹层
index.ts             registerRootComponent
src/types.ts         数据模型（Account / Category / Txn / Settings / ImportBatch）
src/accountTypes.ts  账户类型分组 / 中文名 / 按账户名推断类型（导入和迁移共用）
src/banks.ts         银行列表（全名 / 简称 / 品牌色），卡片账户用
src/bankMarks.ts     17 家常见银行的真实标识路径（1024×1024，填充路径）
src/AccountIcon.tsx  账户头像：支付宝 / 微信 / 银行 / 现金 / 余额宝等理财钱包图标
src/CategoryGrid.tsx 两级分类图标网格（记账页 / 账本筛选共用）
src/seed.ts          默认分类、账户、子分类图标、配色
src/utils.ts         金额（分）、日期、分类层级、统计、CSV
src/store.tsx        全局状态、持久化、迁移、每日快照、导入批次
src/import/csv.ts    CSV 解析、表头识别、字段映射、转账、去重（纯函数，可单测）
src/import/entities.ts 导入时按名字补全账户 / 分类（纯函数，可单测）
src/ui.tsx           主题 Context + Card/Segmented/TxnRow/PageTransition/SlideOver 等
src/CalendarSheet.tsx 记账用的白色日历（固定浅色） + 电子表式时间滚轮
src/AccountEditor.tsx 新建 / 修改账户（选择类型列表 + 银行图标网格）
src/EntrySheet.tsx   记一笔 / 编辑 / 转账（一级图标网格 → 二级图标网格 + 数字键盘）
src/screens/         Ledger / AccountDetail / Assets / Preferences / Settings / Backup / Manage / Import
scripts/shot.ps1     重启 App + 截图
scripts/logs.ps1     崩溃与 JS 错误
scripts/test-import.ts  CSV 导入解析、去重、自动建账户/分类、转账测试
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
adb connect 192.168.31.87:5555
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
- 账户 `bank` 存 `banks.ts` 的 id，只有储蓄卡 / 信用卡会设置；`settings.backup = { auto, every }` 控制自动备份（`every: 'day' | 'week' | 'month'`）；`settings.timePrecision` 控制记账时间显示到日 / 分钟；数据版本 `version: 8`。
- 账户 `type` 除现金 / 储蓄卡 / 信用卡 / 支付宝 / 微信 / 其他外，还有余额宝 `yuebao`、余利宝 `yulibao`、小荷包 `xiaohebao`、蚂蚁财富 `mayi`、微信零钱通 `wechat_lqt`、腾讯理财通 `tencent_lct`、QQ钱包 `qq`、抖音钱包 `douyin`、多多钱包 `pdd`；名称和分组见 `accountTypes.ts`，图标见 `assets/account-icons/`。
- 账户有 `hidden`（隐藏）和 `archived`（归档）两个独立状态：都不出现在记账选择里，归档账户也不计入资产汇总；有历史记录的账户删除时会改为归档。
- 数据结构变更必须：改 `types.ts` 的 `version`、在 `store.tsx` 的 `migrate()` 里加一档迁移；`migrate()` 会给老数据补 `settings.backup` / `settings.timePrecision` / `accounts.archived` 默认值；v7→v8 会按账户名把老账户补成更细类型（如余额宝、微信零钱通）。

## 账单导入约定

- 账单里写了名字、本地没有的账户 / 分类：导入时按名字自动创建（`src/import/entities.ts` 的 `planEntities`），不再兜底到默认账户 / 分类；能认出银行的账户会自动带上 `bank`。
- 「缺省设置」里的默认账户 / 分类只对「整列没写值」的行生效。
- 新建分类优先沿用预置分类的图标和颜色；`父·子` 形式会挂到同名父分类下，父 / 子已存在则复用，只补缺的那一层。
- 同名的归档分类会被重新启用（`archived: false`），不会建出重名分类。
- 导入批次会记录新建的账户 / 分类 id；撤销导入时，只删掉这批新建且已没有账单引用的那些。
- 去重键里，待新建的账户用 `new:账户名` 参与计算，避免同名同金额的两条被误判重复。
- 转账：类型列是「转账」且映射到「账户2 / 转入账户」时，导入成真正的转账（`accountId → toAccountId`）；没有转入账户列的账单仍按手动补记跳过，并在跳过原因里说明。

## 约定

- 颜色只从 `theme.ts` 取；例外是 `banks.ts` / `AccountIcon.tsx` 的品牌色、`CalendarSheet` 固定的白色日历配色、`EntrySheet` 里两处历史硬编码（标签灰、分割线）。
- 新增页面用 `Screen` + `Header`，不要自己处理安全区。
- 列表项点击用 `TxnRow`，不要重复写样式。
- 底部导航是三段胶囊 + 右侧圆形新增（`App.tsx` 的 `TabBar`），不再有「我的」Tab；设置入口是各页右上角的 `SettingsButton`。
- 底部导航是磨砂玻璃：内容包在 `BlurTargetView` 里，`BlurView` 通过 `blurTarget` 引用它；`tint` 用主题的 `isDark` 选。
- 子页面（设置 / 分类管理 / 导入 / 备份与恢复）走 `SubKey[]` 栈，系统返回键 / 左滑返回上一级，栈空才退出 App；记账偏好设置不走 App 子页面栈，只用记账页里的 `SlideOver`；账户详情用单独的 `accountId` 状态，返回回资产列表。
- 页面切换用 `ui.tsx` 的 `PageTransition`：Tab 之间淡入上移，子页面用 `slide` / `back` 做左右整页滑动；展开二级分类用 `LayoutAnimation`。记账界面里的记账偏好设置 / 分类管理用 `ui.tsx` 的 `SlideOver` 整页从右侧滑入、向右滑出。
- 记账日期只用 `CalendarSheet`（固定白色），不要改回「今天 / 昨天 / 前天」快捷项，也不要用系统日期弹窗；所有日期都用圆形按钮。开启时间精度时日历底部显示时间行，点时间打开电子表式双列滚轮（上下滑选时 / 分），不要再用系统圆形钟表。
- 记账界面参考 iCost：顶部类型切换、一级分类图标网格、点开一级分类后显示二级分类图标网格、账户按钮、金额 + 日期/备注卡片、底部自定义数字键盘（保存再记 / 完成）。只允许保存叶子分类 id；打开时先显示一级网格，不自动展开二级。一级分类网格末尾固定一个同风格的「设置」图标，点开直接进入分类管理；转账页两个账户之间有三根上下交换的按钮。
- 分类选择是两级图标网格：一级图标 → 二级图标；只允许保存叶子分类 id。账本筛选的分类选择也复用 `CategoryGrid`，一级网格里点一级 → 二级网格；顶级「全部分类」清空筛选，二级里的「全部」代表整个一级分类。账户筛选用带 `AccountAvatar` 图标的列表，不是纯文字列表。
- 记账偏好里「分类管理」放在「记账时间精确到分钟」上方；不从设置页进入，只从记账页右上角齿轮整页打开，标题必须是「记账偏好设置」。偏好页不要显示底部小字说明，分类管理行不要显示数量。
- 分类管理右上角是「排序」文字 + 更大的「+」按钮（排序在加号左边），点击加号新建一级分类（类型在编辑面板里选）。排序模式下，一级 / 二级分类右侧显示 `reorder-three` 三根横杠，按住拖动调整同级顺序；不要再使用上下箭头按钮。`reorderCategory(id, targetId)` 负责同级重排，拖拽只允许在同一类型 / 同一父分类内移动。
- 设置页不显示「记账偏好」，所有行都不显示右侧说明文字（如 CSV / 笔数）；设置页只保留分类管理、导入账单、导出 CSV、备份与恢复和外观。
- 账户选择用 `AccountPicker`（账户按钮 + 上下滚动弹层），不要再用横向账户 chips。
- 底部弹层（账户更多 / 新建账户 / 分类编辑 / 账户选择 / 日历 / 账本筛选）不加暗色遮罩，只让面板从下方滑入；不要用 `backgroundColor: t.overlay` 包 Modal 根节点。记账偏好设置 / 分类管理是从右侧整页滑入的 `SlideOver`，不是底部弹层。
- 账户头像统一用 `AccountAvatar`，不要再画「品牌色 + 两字简称」的文字方块；支付宝 / 微信走 Ionicons 的 `logo-alipay` / `logo-wechat`。
- 内容区底部留白至少 150，避免被悬浮导航挡住。
- 快照（`jz:snap:YYYY-MM-DD`）策略：按 `settings.backup.every`（每天 / 每周 / 每月）自动存，关掉 auto 后只手动；内容与上一份完全相同则跳过；最多 `MAX_SNAPS=7` 份，总量超过 `SNAP_BUDGET=8MB` 时删最旧的；`writeSnap()` 每次启动每天只检查一次，手动备份用 `{ force: true }` 绕过去重和间隔。
- JSON 备份：导出用 `new File(Paths.cache, ...)` 写文件再 `Sharing.shareAsync`，不要用 `Share.share` 发大文本（Android 会因 Intent 大小限制静默失败）；导入支持文件选择（DocumentPicker）和粘贴两种。

## 已知限制

- 账户不能拖拽排序。
- 分类拖拽只能在同一级、同一类型 / 同一父分类内重排，不能把一级分类拖成子分类，也不能把分类拖到支出 / 收入之间。
- 账户图标里 17 家常见银行（工行 / 建行 / 农行 / 中行 / 交行 / 招行 / 邮储 / 中信 / 浦发 / 民生 / 兴业 / 光大 / 平安 / 华夏 / 广发 / 北京 / 南京）有真实标识路径，上海 / 宁波 / 江苏 / 其他银行用品牌色 + 银行大楼图形；支付宝 / 微信是 Ionicons 里的品牌标识；余额宝 / 余利宝 / 小荷包 / 蚂蚁财富 / 微信零钱通 / 腾讯理财通 / QQ钱包 / 抖音钱包 / 多多钱包用 `assets/account-icons/` 里的品牌图标。
- 导出 CSV 走系统分享面板的文本消息，列固定为 `日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币,标签`（iCost 模板格式，金额一律正数，日期 `YYYY年MM月DD日 HH:mm:ss`）；导出 JSON 走缓存文件 + 分享（`expo-sharing`）。
- 只支持 CNY 显示，多币种是 P1。
- 未接后端，换机靠导出/导入 JSON。
- 账单导入只支持 UTF-8 的 CSV：微信导出的 xlsx、支付宝 GBK 编码的 CSV 需要先转成 UTF-8 CSV。
- 只有带「账户2 / 转入账户」列的账单才能自动导成转账；微信 / 支付宝那种单账户账单里的转账仍需手动补记。
- 本地打包需装 NDK（RN 0.88 默认 28.2，本机是 30.0.16248370，已在 `android/build.gradle` 里指定）；CI 装的是 workflow 里列的版本。
