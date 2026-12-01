import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Divider, Header, RowItem, Screen, Segmented, SheetRow, useTheme } from '../ui';
import { useStore } from '../store';
import { fmtBytes, toCSV } from '../utils';

/**
 * 设置页：由各 Tab 右上角的「我的」按钮进入。
 * 分类管理、导入（账单 CSV / 备份 JSON）、导出、备份与恢复、外观。
 */
export function SettingsScreen({
  onBack,
  onOpenCategories,
  onOpenImport,
}: {
  onBack: () => void;
  onOpenCategories: () => void;
  onOpenImport: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, setSettings, listSnapshots, restoreSnapshot, backupNow } = useStore();
  const [exportOpen, setExportOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [snaps, setSnaps] = useState<{ key: string; day: string; bytes: number; txns: number }[]>([]);

  const share = async (text: string, title: string) => {
    try {
      await Share.share({ message: text, title });
    } catch (e) {
      console.warn(e);
    }
  };

  const openBackup = async () => {
    setSnaps(await listSnapshots());
    setBackupOpen(true);
  };

  return (
    <Screen>
      <Header
        title="设置"
        left={
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
      />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem
              icon="pricetags-outline"
              title="分类管理"
              value={`${data.categories.filter((c) => !c.archived).length} 个`}
              onPress={onOpenCategories}
            />
            <Divider />
            <RowItem
              icon="cloud-download-outline"
              title="导入"
              value="账单 CSV / JSON 备份"
              onPress={onOpenImport}
            />
            <Divider />
            <RowItem
              icon="share-outline"
              title="导出"
              value="CSV / JSON"
              onPress={() => setExportOpen(true)}
            />
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card>
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.text, marginBottom: 12 }}>外观</Text>
            <Segmented
              value={data.settings.theme}
              onChange={(v) => setSettings({ theme: v })}
              options={[
                { value: 'system', label: '跟随系统' },
                { value: 'light', label: '浅色' },
                { value: 'dark', label: '深色' },
              ]}
            />
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem
              icon="time-outline"
              title="备份与恢复"
              value={`${data.txns.length} 笔 · 本机`}
              onPress={openBackup}
            />
          </Card>
        </View>

        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 12, marginTop: 24 }}>
          一贫如洗 · yprx 1.2.1
        </Text>
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 4 }}>
          数据仅保存在本机
        </Text>
      </ScrollView>

      {/* 账单导出 */}
      <Modal
        visible={exportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExportOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: t.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              paddingTop: 16,
              paddingBottom: insets.bottom + 12,
            }}
          >
            <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: '600', color: t.text }}>
              账单导出
            </Text>
            <Text style={{ textAlign: 'center', fontSize: 12, color: t.sub, marginTop: 4 }}>
              共 {data.txns.length} 笔账单，通过系统分享面板发出
            </Text>
            <View style={{ marginTop: 10 }}>
              <SheetRow
                label="导出 CSV（表格）"
                onPress={() => {
                  setExportOpen(false);
                  share(toCSV(data), 'yprx CSV');
                }}
              />
              <SheetRow
                label="导出 JSON（完整备份）"
                onPress={() => {
                  setExportOpen(false);
                  share(JSON.stringify(data, null, 2), 'yprx JSON');
                }}
              />
            </View>
            <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
              <Button title="取消" kind="ghost" onPress={() => setExportOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={backupOpen} transparent animationType="fade" onRequestClose={() => setBackupOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: t.card,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              paddingTop: 18,
              paddingBottom: insets.bottom + 20,
              maxHeight: '70%',
            }}
          >
            <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: '600', color: t.text }}>
              备份与恢复
            </Text>
            <Text style={{ textAlign: 'center', fontSize: 12, color: t.sub, marginTop: 4 }}>
              每天首次改动存一份 · 最多 7 份 · 总量超过 8 MB 先删最旧的
            </Text>
            <Text style={{ textAlign: 'center', fontSize: 12, color: t.sub, marginTop: 2 }}>
              {snaps.length
                ? `共 ${snaps.length} 份 · ${fmtBytes(snaps.reduce((s, x) => s + x.bytes, 0))}`
                : '暂无备份'}
            </Text>
            <View style={{ paddingHorizontal: 20, marginTop: 10 }}>
              <Text style={{ fontSize: 11, color: t.sub, lineHeight: 17 }}>
                备份保存在这台手机本地（AsyncStorage，键名以 jz:snap: 开头），用来在误删、误导入、数据异常时回滚；卸载 App
                或换机后会一并丢失，长期保存请用「导出 → JSON」保存到手机之外。
              </Text>
            </View>
            <ScrollView style={{ marginTop: 12 }}>
              {snaps.length === 0 ? (
                <Text style={{ textAlign: 'center', color: t.sub, fontSize: 13, paddingVertical: 28 }}>
                  暂无备份
                </Text>
              ) : (
                snaps.map((s) => (
                  <Pressable
                    key={s.key}
                    onPress={() =>
                      Alert.alert('恢复备份', `用 ${s.day} 的数据覆盖当前数据？`, [
                        { text: '取消', style: 'cancel' },
                        {
                          text: '恢复',
                          style: 'destructive',
                          onPress: async () => {
                            try {
                              await restoreSnapshot(s.key);
                              setBackupOpen(false);
                            } catch (e) {
                              Alert.alert('恢复失败', '备份文件已损坏');
                            }
                          },
                        },
                      ])
                    }
                    style={{
                      height: 54,
                      paddingHorizontal: 22,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="time-outline" size={16} color={t.sub} />
                      <Text style={{ fontSize: 14, color: t.text }}>{s.day}</Text>
                    </View>
                    <Text style={{ fontSize: 12, color: t.sub, flex: 1, textAlign: 'right', marginRight: 14 }}>
                      {fmtBytes(s.bytes)} · {s.txns} 笔
                    </Text>
                    <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
            <View style={{ paddingHorizontal: 16, marginTop: 12, gap: 8 }}>
              <Button
                title="立即备份"
                icon="save-outline"
                onPress={async () => {
                  await backupNow();
                  setSnaps(await listSnapshots());
                  Alert.alert('已备份', '今天的数据快照已保存');
                }}
              />
              <Button
                title="导出 JSON（保存到手机外）"
                kind="ghost"
                icon="share-outline"
                onPress={() => share(JSON.stringify(data, null, 2), 'yprx JSON')}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
