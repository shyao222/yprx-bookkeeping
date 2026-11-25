import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Divider, RowItem, Screen, Segmented, useTheme } from '../ui';
import { useStore } from '../store';
import { toCSV } from '../utils';

export function MeScreen({
  onOpenCategories,
  onOpenImport,
}: {
  onOpenCategories: () => void;
  onOpenImport: () => void;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, setSettings, replaceData, listSnapshots, restoreSnapshot, backupNow } = useStore();
  const [importOpen, setImportOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [backupOpen, setBackupOpen] = useState(false);
  const [snaps, setSnaps] = useState<{ key: string; day: string }[]>([]);

  const share = async (text: string, title: string) => {
    try {
      await Share.share({ message: text, title });
    } catch (e) {
      console.warn(e);
    }
  };

  const doImport = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.txns)) throw new Error('格式不对');
      replaceData(parsed);
      setImportOpen(false);
      setJsonText('');
      Alert.alert('导入成功', `已导入 ${parsed.txns.length} 笔记录`);
    } catch (e) {
      Alert.alert('导入失败', '请确认粘贴的是本 App 导出的 JSON 内容');
    }
  };

  const openBackup = async () => {
    setSnaps(await listSnapshots());
    setBackupOpen(true);
  };

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 150 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16 }}>
          <Text style={{ fontSize: 24, fontWeight: '700', color: t.text }}>我的</Text>
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem
              icon="pricetags-outline"
              title="分类管理"
              value={`${data.categories.filter((c) => !c.archived).length} 个`}
              onPress={onOpenCategories}
            />
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem icon="document-text-outline" title="导出 CSV" onPress={() => share(toCSV(data), 'yprx CSV')} />
            <Divider />
            <RowItem
              icon="code-download-outline"
              title="导出 JSON"
              onPress={() => share(JSON.stringify(data, null, 2), 'yprx JSON')}
            />
            <Divider />
            <RowItem
              icon="document-attach-outline"
              title="导入账单（CSV）"
              value={data.imports.length ? `${data.imports.length} 次` : undefined}
              onPress={onOpenImport}
            />
            <Divider />
            <RowItem icon="cloud-upload-outline" title="导入 JSON" onPress={() => setImportOpen(true)} />
            <Divider />
            <RowItem icon="time-outline" title="备份与恢复" value={`${data.txns.length} 笔`} onPress={openBackup} />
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

        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 12, marginTop: 24 }}>
          yprx 1.0.0
        </Text>
        <Text style={{ textAlign: 'center', color: t.sub, fontSize: 11, marginTop: 4 }}>
          数据仅保存在本机
        </Text>
      </ScrollView>

      <Modal visible={importOpen} transparent animationType="fade" onRequestClose={() => setImportOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 18 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text, marginBottom: 6 }}>
              导入 JSON
            </Text>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 12 }}>
              粘贴之前「导出 JSON」得到的内容，导入会覆盖当前全部数据。
            </Text>
            <TextInput
              value={jsonText}
              onChangeText={setJsonText}
              multiline
              placeholder='{"version":1,"txns":[...]}'
              placeholderTextColor={t.sub}
              style={{
                height: 180,
                backgroundColor: t.card2,
                borderRadius: 12,
                padding: 10,
                color: t.text,
                fontSize: 12,
                textAlignVertical: 'top',
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button title="取消" kind="ghost" style={{ flex: 1 }} onPress={() => setImportOpen(false)} />
              <Button title="导入" style={{ flex: 1 }} onPress={doImport} disabled={!jsonText.trim()} />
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
              每天首次改动自动存一份，保留最近 7 天
            </Text>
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
                      height: 50,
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
                    <Text style={{ fontSize: 13, color: t.primary }}>恢复</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>
            <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
              <Button
                title="立即备份"
                icon="save-outline"
                onPress={async () => {
                  await backupNow();
                  setSnaps(await listSnapshots());
                  Alert.alert('已备份', '今天的数据快照已保存');
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
