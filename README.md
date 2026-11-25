# yprx

yprx 是一个只给自己用的记账 App。iOS / Android 都能跑，数据只存本机，不联网、无广告。

## 功能

- **两级分类**：父分类 + 子分类，记账时先选大类再选小类，统计按大类聚合、可展开看明细
- **记一笔**：支出 / 收入 / 转账，金额用整数「分」存储，编辑、删除、5 秒撤销
- **记一笔页**：本月概览 + 搜索 + 按类型/账户/分类筛选 + 按日分组的账单流
- **统计**：分类环形图、近 6 个月趋势
- **资产**：净资产、账户余额、隐藏账户
- **分类管理**：图标（40+）、颜色、排序、子分类增删
- **数据**：导出 CSV / JSON、导入 JSON、导入 CSV 账单（表头自动识别、列映射、去重、按批次撤销）、每日自动快照保留 7 天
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

## 数据

- 存在手机本地（AsyncStorage），不经过任何服务器
- 「我的 → 导入账单（CSV）」可以从其他记账 App 迁移：选文件或粘贴文本，自动识别表头、手动改列、按单号/内容去重，导入后可按批次撤销
- 「我的 → 导出 JSON」把全部数据发到微信/文件，换机时「导入 JSON」恢复
- 「备份与恢复」每天自动留一份快照，最多 7 份

## 目录

```
App.tsx              入口、底部 Tab（记账 / 统计 / 资产 / 我的）
src/
  types.ts           数据模型
  seed.ts            默认分类与图标
  utils.ts           金额、日期、统计、CSV
  store.tsx          状态、持久化、迁移、快照、导入批次
  ui.tsx             主题与基础组件
  import/csv.ts      CSV 解析、表头识别、字段映射、去重
  EntrySheet.tsx     记一笔 / 编辑
  screens/
    Ledger.tsx       记账（概览 + 账单流）
    Stats.tsx        统计
    Assets.tsx       资产
    Manage.tsx       分类管理
    Import.tsx       导入账单（CSV）
    Me.tsx           我的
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
