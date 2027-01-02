# yprx App — 开发说明（给 AI / 自己看）

## 技术栈

- Expo SDK 58 / React Native 0.88.2 / TypeScript（strict）
- 单机存储：AsyncStorage（`jz:data:v1`），无后端
- 应用标识：显示名 `一贫如洗`、包名 `com.shouhua.yprx`、scheme `yprx`；本地存储键沿用 `jz:*` 以免丢数据
- 图标：`design/yprx-icon-wash` 导出到 `assets/`（自适应图标前景 + `#1C1E24` 底色）
- 图表：`react-native-svg` 手写环形图 + View 柱状图
- 组件图标：`@expo/vector-icons`（Ionicons）
- 触感反馈：`expo-haptics`（Android 14+ 用系统最轻的 `SEGMENT_FREQUENT_TICK`，旧系统 / iOS 回退 Soft / selection；统一走 `src/haptics.ts`，不要直接用 `Vibration`）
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
src/ui.tsx           主题 Context + Card/Segmented/TxnRow/PageTransition/SlideOver/CircleButton 等
src/Text.tsx         全局 Text 包装（Android 显式 sans-serif，避免系统字体加粗 / 替换时缺字）
src/haptics.ts       轻触反馈封装（Android 14+ 系统最轻触感，回退 expo-haptics Soft / selection）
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

> 改 JS / TS / 样式时用 Expo Go + Metro 热更新，不要每次都构建 APK；需要安装到手机时优先在本机用 Gradle / Android Studio 构建 APK，不再每次都等 GitHub Actions。GitHub Actions 仍会在 push `main` / `v*` tag 时自动构建并挂 Release，作为备份和分享渠道。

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
- 记账既可以存一级分类 id，也可以存二级分类 id（不想用二级分类时直接选一级分类本身）。
- 统计按 `rootOf()` 聚合，子分类只做明细展示。
- 删除父分类会连同子分类一起删除/归档。
- 金额一律整数「分」，禁止浮点元。
- 时间一律 ISO 字符串，展示时再格式化。需要按日 / 月 / 年分组时用 `dayKeyOf()` / `monthKeyOf()` 转成本地日历日期，不要直接 `occurredAt.slice(0, 10)`：本地凌晨的记录在 UTC 里是前一天，直接切片会算到错误的日子 / 月份。
- 账户 `bank` 存 `banks.ts` 的 id，只有储蓄卡 / 信用卡会设置；`settings.backup = { auto, every }` 控制自动备份（`every: 'day' | 'week' | 'month'`）；`settings.timePrecision` 控制记账时间显示到日 / 分钟；`settings.showArchivedAccounts` 控制账本「全部账户」是否显示已归档账户的记录（默认 false）；数据版本 `version: 9`。
- 账户 `type` 除现金 / 储蓄卡 / 信用卡 / 支付宝 / 微信 / 其他外，还有余额宝 `yuebao`、余利宝 `yulibao`、小荷包 `xiaohebao`、蚂蚁财富 `mayi`、微信零钱通 `wechat_lqt`、腾讯理财通 `tencent_lct`、QQ钱包 `qq`、抖音钱包 `douyin`、多多钱包 `pdd`；名称和分组见 `accountTypes.ts`，图标见 `assets/account-icons/`。
- 账户有 `hidden`（隐藏）和 `archived`（归档）两个独立状态：都不出现在记账选择里，归档账户也不计入资产汇总；有历史记录的账户删除时会改为归档。
- 数据结构变更必须：改 `types.ts` 的 `version`、在 `store.tsx` 的 `migrate()` 里加一档迁移；`migrate()` 会给老数据补 `settings.backup` / `settings.timePrecision` / `settings.showArchivedAccounts` / `accounts.archived` 默认值；v7→v8 会按账户名把老账户补成更细类型（如余额宝、微信零钱通）；v8→v9 补账本归档显示开关。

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
- 所有 `<Text>` 一律从 `src/Text.tsx` 导入，不要从 `react-native` 导入：它会为 Android 显式指定 `sans-serif`，避免 Xiaomi HyperOS 等系统把默认字体加粗 / 替换后，Fabric 测量字体（Typeface.DEFAULT）和实际渲染字体不一致，导致文字末尾被换到看不见的第二行。RN 固定在 0.88.2（含 Android 15+ `useBoundsForWidth` 换行与测量不一致的修复，不要再降回 0.88.1）。
- 加号 / 三个点等独立图标按钮统一用 `ui.tsx` 的 `CircleButton`（默认 40×40 圆形、图标 22~24），不要再用孤立的小图标；`Header` 两侧预留宽度是 88。
- 新增页面用 `Screen` + `Header`，不要自己处理安全区。
- 列表项点击用 `TxnRow`，不要重复写样式。
- 底部导航是三段胶囊 + 右侧圆形新增（`App.tsx` 的 `TabBar`），不再有「我的」Tab；设置入口是各页右上角的 `SettingsButton`。
- 底部导航是磨砂玻璃：内容包在 `BlurTargetView` 里，`BlurView` 通过 `blurTarget` 引用它；`tint` 用主题的 `isDark` 选。`BlurTargetView` 必须铺不透明的 `t.bg` 背景，否则 Tab 切换淡入淡出时模糊会采到透明像素。Tab 切换只用 `PageTransition` 的 fade，不要再叠加 `LayoutAnimation`；`PageTransition` 的 fade 必须开启 `needsOffscreenAlphaCompositing`，否则 Android 上页面整体淡入淡出时，卡片的 `elevation` 阴影不会跟着透明，会在蓝卡片 / 白卡片四周显示一圈黑边。
- 子页面（设置 / 分类管理 / 导入 / 备份与恢复）走 `SubKey[]` 栈，系统返回键 / 左滑返回上一级，栈空才退出 App；记账偏好设置不走 App 子页面栈，只用记账页里的 `SlideOver`；账户详情用单独的 `accountId` 状态，返回回资产列表。
- 页面切换用 `ui.tsx` 的 `PageTransition`：Tab 之间淡入上移，子页面用 `slide` / `back` 做左右整页滑动；展开二级分类用 `LayoutAnimation`。记账界面里的记账偏好设置 / 分类管理用 `ui.tsx` 的 `SlideOver` 整页从右侧滑入、向右滑出。
- 记账日期只用 `CalendarSheet`（固定白色），不要改回「今天 / 昨天 / 前天」快捷项，也不要用系统日期弹窗；所有日期都用圆形按钮。日期按钮始终直接显示 `M月D日 HH:mm`（不依赖时间精度开关）；开启时间精度时日历底部显示时间行，点时间打开电子表式双列滚轮（上下滑选时 / 分），不要再用系统圆形钟表。
- 记账界面参考 iCost：顶部类型切换、一级分类图标网格、点一级分类时直接选中该一级分类本身并在它所在行下方展开二级分类网格（再点一次同一个一级分类收起，回到全部一级分类）、账户按钮、金额 + 日期/备注卡片、底部自定义数字键盘（加减乘除、保存再记 / 完成）。一级分类本身可以直接保存，二级网格里不要再放「一级分类」格子；二级区域底部要有分隔横线，和下面的一级分类区分开。打开时先显示全部一级分类，不自动展开二级。一级 / 二级分类网格末尾都固定一个同风格的「设置」图标，点开直接进入分类管理；转账页两个账户之间有三根上下交换的按钮。金额的 `¥` 和数字在同一行里用 `alignItems: 'center'` 垂直居中对齐（`¥` 用小字号），不要再放回同一个 `<Text>` 里只靠基线对齐。金额支持加减乘除算式（`+ - × ÷`，先乘除后加减），输入算式时在旁边显示 `= 结果` 预览。键盘 / 保存等触感统一走 `src/haptics.ts` 的最轻档反馈。
- 账本页的时间范围是「本月 / 全部时间」二选一（`allTime` 状态）：全部时间时忽略月份，当前类型 / 账户 / 分类 / 搜索条件仍生效，用来查某个分类的全部历史记录。切换按钮放在月份切换器右边；选「全部时间」后隐藏月份切换器，标题与概览文案同步改成全部。
- 账本「全部账户」默认隐藏已归档账户的记录（转出 / 转入涉及归档账户也算）；设置页「全部账户中显示已归档账户」开关（`settings.showArchivedAccounts`）可重新显示。显式筛选了某个账户时按用户选择展示；归档账户的记录仍能在账户详情里查看。
- 统计时间维度固定为 周 / 月 / 年 / 全部 / 范围（`Mode`），周期模式用左右圆形箭头切换；范围为自选起止日期，复用 `CalendarSheet`（打开时传 `minDate` / `maxDate` 限制），首次进入范围时用当前周期初始化，之后切换维度会保留用户选的范围。汇总统一走 `totalsInRange` / `categoryTotalsInRange`（`dayKeyOf` 本地 day key 字符串比较，含首尾）；趋势图按维度自适应：近 6 周 / 近 6 个月 / 近 6 年 / 按年（超过 12 年标成近 12 年）/ 按日、按月、按年。
- 资产页显示「净资产」，下面两行是「总资产 / 总负债」。长按有效账户行直接拖动，松手即调用 `moveAccountTo(id, index)` 完成排序，不需要再点「完成」确认；拖动时其他行让开、在插入位置留出空隙（不用插入位置线），其他行的位移动画用 `Animated` 驱动（Fabric 上 `LayoutAnimation` 不生效，不要再改回去）；拖动期间把所有行改成绝对定位并按最终顺序计算目标位置。被拖行也必须用同一个 `shift` Animated.Value 跟随手指（不要另建 `dragPan` / 切换到另一个 Animated 节点，否则同一行先做过让位动画再拖时会偶发卡住不动）；拖动开始和结束时先 `stopAnimation()` 再把值归零，松手后恢复普通布局。隐藏 / 归档账户不参与拖拽排序。账户区域不再显示「长按拖动排序」之类的右上角提示文字。
- 本机快照每条右侧有删除按钮，二次确认后调用 `deleteSnapshot(key)` 直接删除；删除当天快照后 `snapDayRef` 归零，下一次数据变化会按设定间隔重新判断是否生成。
- 分类选择是两级图标网格：一级图标 → 二级图标；记账时可以保存一级分类本身，也可以保存二级分类。账本筛选的分类选择复用 `CategoryGrid`，一级网格里点一级 → 二级网格；顶级「全部分类」清空筛选，二级里的「全部」代表整个一级分类。账户筛选用带 `AccountAvatar` 图标的列表，不是纯文字列表。
- 记账偏好里「分类管理」放在「记账时间精确到分钟」上方；不从设置页进入，只从记账页右上角齿轮整页打开，标题必须是「记账偏好设置」。偏好页不要显示底部小字说明，分类管理行不要显示数量。
- 分类管理右上角只有「+」按钮，点击新建一级分类（类型在编辑面板里选）；不要再放「排序 / 完成」按钮或三根横杠拖拽把手。长按一级 / 二级分类直接拖动排序，松手完成；单击仍用于展开二级分类或编辑分类。`moveCategoryTo(id, index)` 负责同级重排，拖拽只允许在同一类型 / 同一父分类内移动。拖动时其他分类让开、在插入位置留出空隙（不用插入位置线），其他项的位移动画用 `Animated` 驱动（不要用 `LayoutAnimation`）；计算插入位置用拖动开始时的布局快照，避免其他项移动后抖动。被拖分类同样复用各自的位移 Animated.Value 跟随手指（不要切换到另一个 `dragPan` 值）；拖动开始 / 结束时先 `stopAnimation()` 再归零，避免 transform 残留导致错位或卡住。
- 设置页不显示「记账偏好」，所有行都不显示右侧说明文字（如 CSV / 笔数）；设置页只保留分类管理、导入账单、导出 CSV、备份与恢复、账本「全部账户中显示已归档账户」开关和外观。
- 账户选择用 `AccountPicker`（账户按钮 + 上下滚动弹层），不要再用横向账户 chips。
- 底部弹层（账户更多 / 新建账户 / 分类编辑 / 账户选择 / 日历 / 账本筛选）不加暗色遮罩，只让面板从下方滑入；不要用 `backgroundColor: t.overlay` 包 Modal 根节点。记账偏好设置 / 分类管理是从右侧整页滑入的 `SlideOver`，不是底部弹层。
- 账户头像统一用 `AccountAvatar`，不要再画「品牌色 + 两字简称」的文字方块；支付宝 / 微信走 Ionicons 的 `logo-alipay` / `logo-wechat`。
- 内容区底部留白至少 150，避免被悬浮导航挡住。
- 快照（`jz:snap:YYYY-MM-DD`）策略：按 `settings.backup.every`（每天 / 每周 / 每月）自动存，关掉 auto 后只手动；内容与上一份完全相同则跳过；最多 `MAX_SNAPS=7` 份，总量超过 `SNAP_BUDGET=8MB` 时删最旧的；`writeSnap()` 每次启动每天只检查一次，手动备份用 `{ force: true }` 绕过去重和间隔。
- JSON 备份：导出用 `new File(Paths.cache, ...)` 写文件再 `Sharing.shareAsync`，不要用 `Share.share` 发大文本（Android 会因 Intent 大小限制静默失败）；导入支持文件选择（DocumentPicker）和粘贴两种。

## 已知限制

- 账户拖拽排序只针对当前有效账户；隐藏 / 归档账户排在各自分组里，不参与有效账户之间的拖拽。
- 分类拖拽只能在同一级、同一类型 / 同一父分类内重排，不能把一级分类拖成子分类，也不能把分类拖到支出 / 收入之间。
- 账户图标里 17 家常见银行（工行 / 建行 / 农行 / 中行 / 交行 / 招行 / 邮储 / 中信 / 浦发 / 民生 / 兴业 / 光大 / 平安 / 华夏 / 广发 / 北京 / 南京）有真实标识路径，上海 / 宁波 / 江苏 / 其他银行用品牌色 + 银行大楼图形；支付宝 / 微信是 Ionicons 里的品牌标识；余额宝 / 余利宝 / 小荷包 / 蚂蚁财富 / 微信零钱通 / 腾讯理财通 / QQ钱包 / 抖音钱包 / 多多钱包用 `assets/account-icons/` 里的品牌图标。
- 导出 CSV 走系统分享面板的文本消息，列固定为 `日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币,标签`（iCost 模板格式，金额一律正数，日期 `YYYY年MM月DD日 HH:mm:ss`）；导出 JSON 走缓存文件 + 分享（`expo-sharing`）。
- 只支持 CNY 显示，多币种是 P1。
- 未接后端，换机靠导出/导入 JSON。
- 账单导入只支持 UTF-8 的 CSV：微信导出的 xlsx、支付宝 GBK 编码的 CSV 需要先转成 UTF-8 CSV。
- 只有带「账户2 / 转入账户」列的账单才能自动导成转账；微信 / 支付宝那种单账户账单里的转账仍需手动补记。
- 本地打包需装 NDK（RN 0.88 默认 28.2，本机是 30.0.16248370，已在 `android/build.gradle` 里指定）；CI 装的是 workflow 里列的版本。
