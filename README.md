# yprx

yprx (一贫如洗) 是一个只给自己用的记账 App。iOS / Android 都能跑，数据只存本机，不联网、无广告。

## 功能

- **两级分类**：一级分类用图标网格展示，点开一级图标再选二级图标；统计按大类聚合、可展开看明细
- **记一笔**：支出 / 收入 / 转账，金额用整数「分」存储，编辑、删除、5 秒撤销；日期只走白色日历，不再用「今天 / 昨天 / 前天」快捷项
- **记账偏好**：记账界面右上角齿轮直接打开，可开启「记账时间精确到分钟」（账本和账户详情显示时:分、记账时可选时间），分类管理也收在这里
- **账户选择**：不再左右滑动一排账户，改为一个账户按钮，点开上下滚动选择，带余额和图标
- **账本页**：本月概览 + 搜索 + 按类型/账户/分类筛选 + 按日分组的账单流
- **底部导航**：圆角长条里放「账本 / 资产 / 统计」，右侧圆形按钮随时记一笔；HyperOS 风格清透磨砂材质；页面切换有淡入 / 滑入动画
- **统计**：分类环形图、近 6 个月趋势
- **资产**：净资产、账户余额、隐藏 / 归档账户；点账户进入详情，可看该账户全部记账记录；详情右上角「更多」提供修改、归档、隐藏、删除
- **账户图标**：支付宝 / 微信使用 App 标识；工行、建行、农行、中行、交行、招行、邮储、中信、浦发、民生、兴业、光大、平安、华夏、广发、北京、南京等 17 家银行使用真实标识，上海 / 宁波 / 江苏 / 其他用品牌色 + 银行图形
- **设置**（右上角）：记账偏好、分类管理、导入账单（CSV）、导出 CSV、备份与恢复（独立页面）、外观
- **备份与恢复**：可开关自动备份并选间隔（每天 / 每周 / 每月）；本机快照最多 7 份、总量超 8 MB 先删最旧的；导出 JSON 走文件分享（大账本也不卡），支持从文件或粘贴恢复
- **分类管理**：图标（40+）、颜色、排序、子分类增删；一级分类展开后，二级分类以图标网格排列
- **数据**：导出 CSV、导出 / 导入 JSON、导入 CSV 账单（表头自动识别、列映射、去重、按批次撤销、对不上名字的账户和分类自动创建、转账按账户1→账户2 直接导入）、本机快照
- **外观**：浅色 / 深色 / 跟随系统
- **离线可用**，无需注册

## 下载安装

每次推送到 `main` 或打 `v*` tag，GitHub Actions 会自动构建 APK：

1. 打开仓库的 **Actions** 页 → 最新一次 `Build Android APK`
2. 页面底部 **Artifacts** → 下载 `yprx-apk`
3. 解压得到 `app-release.apk`，传到手机安装（需允许「安装未知来源应用」）

打 tag 的话 APK 还会自动附到 **Releases** 页面，适合发给别人。

> 包名已从 `com.shouhua.jizhang` 改为 `com.shouhua.yprx`，新版会作为独立 App 安装。旧版数据请先在旧版「我的 → 导出 JSON」，装好新版后再用「导入 JSON」恢复。

> APK 使用 debug 签名，仅供自己安装使用，不能上架应用商店。

## 本地开发

需要 Node 18+，手机装 Expo Go。

```bash
npm install
npx expo start
```

手机与电脑同一 Wi-Fi，用 Expo Go 扫码即可。改代码会热更新。

## 自己构建 APK

需要 JDK 17 + Android SDK：

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

产物在 `android/app/build/outputs/apk/release/app-release.apk`。

> `android/` 是由 `app.json` 生成、不进版本库的目录。如果本机 NDK 版本和 React Native 默认的不一致，在 `android/build.gradle` 顶部的 `rootProject.ext.ndkVersion` 里指定本机版本即可（重新 prebuild 会覆盖，CI 用默认版本）。

## 数据

- 存在手机本地（AsyncStorage），不经过任何服务器
- 「设置 → 导入账单」可以从其他记账 App 迁移：选文件或粘贴文本，自动识别表头、手动改列、按单号/内容去重，导入后可按批次撤销；账单里对不上名字的账户、分类会按名字自动创建；带「账户2 / 转入账户」列的账单（如 iCost）会直接导成转账
- 「设置 → 导出 CSV」把账单发到微信/文件
- 「设置 → 备份与恢复」：自动备份开关 + 间隔（每天/每周/每月），本机快照滚动保留（最多 7 份、总量 ≤ 8 MB，界面显示每份大小）；导出 JSON 文件用于长期保存 / 换机，从文件或粘贴 JSON 可整体恢复
- 自动备份只在本机，卸载或换机会丢失；长期保存请导出 JSON 文件

## 目录

```
App.tsx              入口、底部磨砂导航（账本 / 资产 / 统计 + 圆形新增）、返回栈、账户详情
src/
  types.ts           数据模型
  banks.ts           银行列表（名称 / 简称 / 品牌色）
  bankMarks.ts       17 家常见银行的真实标识路径
  AccountIcon.tsx    账户头像（支付宝 / 微信 / 银行 / 现金）
  seed.ts            默认分类与图标
  utils.ts           金额、日期、统计、CSV
  store.tsx          状态、持久化、迁移、快照、导入批次
  ui.tsx             主题、基础组件、页面切换动画
  CalendarSheet.tsx  白色日历选择器
  AccountEditor.tsx  新建 / 修改账户（银行图标网格）
  import/csv.ts      CSV 解析、表头识别、字段映射、转账、去重
  import/entities.ts 导入时按名字补全账户 / 分类
  EntrySheet.tsx     记一笔 / 编辑（图标分类、账户下拉、记账偏好）
  screens/
    Ledger.tsx       账本（概览 + 账单流）
    AccountDetail.tsx 账户详情 + 修改 / 归档 / 隐藏 / 删除
    Assets.tsx       资产、账户列表、已隐藏 / 已归档
    Preferences.tsx  记账偏好（时间精度、分类管理）
    Backup.tsx       备份与恢复（自动备份、快照、JSON 文件导入导出）
    Stats.tsx        统计
    Settings.tsx     设置（右上角进入）
    Manage.tsx       分类管理（二级图标网格）
    Import.tsx       导入（账单 CSV / 备份 JSON）
scripts/             adb 调试脚本
.github/workflows/   APK 自动构建
```

## 发版

```bash
# 改 package.json 的 version 后
git tag v1.0.1
git push origin v1.0.1
```

Actions 会自动构建并把 APK 挂到 Release。

## License

[MIT](LICENSE)
