import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import {
  Alert, Modal, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Divider, Header, RowItem, Screen, Segmented, useTheme } from '../ui';
import { useStore } from '../store';
import { selectHaptic, tapHaptic } from '../haptics';
import { BackupEvery } from '../types';
import { fmtBytes, ymd } from '../utils';

const EVERY_DAYS: Record<BackupEvery, number> = { day: 1, week: 7, month: 30 };
const EVERY_LABEL: Record<BackupEvery, string> = { day: '每天', week: '每周', month: '每月' };

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}

/**
 * 备份与恢复：独立页面。
 * 自动备份设置、本机快照、JSON 文件导入导出都放这里；
 * 导出走「写文件 + 系统分享」，大账本也不会卡在文本消息的大小限制上。
 */
export function BackupScreen({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const {
    data,
    setSettings,
    listSnapshots,
    restoreSnapshot,
    deleteSnapshot,
    backupNow,
    replaceData,
  } = useStore();

  const [snaps, setSnaps] = useState<
    { key: string; day: string; bytes: number; txns: number }[]
  >([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => setSnaps(await listSnapshots());

  const removeSnapshot = (s: { key: string; day: string }) => {
    tapHaptic();
    Alert.alert('删除这份快照？', `${s.day} 的本机快照会从手机上删除，删除后无法再恢复。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSnapshot(s.key);
            await refresh();
          } catch (e) {
            Alert.alert('删除失败', String((e as Error)?.message ?? e));
          }
        },
      },
    ]);
  };

  useEffect(() => {
    refresh();
  }, []);

  const { auto, every } = data.settings.backup;
  const latest = snaps[0]?.day;
  const totalBytes = snaps.reduce((s, x) => s + x.bytes, 0);

  let scheduleText = '';
  if (!auto) {
    scheduleText = '自动备份已关闭，只能手动「立即备份」';
  } else if (!latest) {
    scheduleText = '还没有备份，下次改动后会自动存一份';
  } else if (latest === ymd(new Date())) {
    scheduleText = `今天已备份（${EVERY_LABEL[every]}一次）`;
  } else {
    scheduleText = `最近一份 ${latest} · 下次不早于 ${addDays(latest, EVERY_DAYS[every])}`;
  }

  const exportJson = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const json = JSON.stringify(data, null, 2);
      const file = new FsFile(Paths.cache, `yprx-backup-${ymd(new Date())}.json`);
      if (file.exists) file.delete();
      await file.write(json);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('无法分享文件', '这台设备没有可用的分享面板，可以改用「粘贴 JSON」。');
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: '导出 JSON 备份',
      });
    } catch (e) {
      Alert.alert('导出失败', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const applyJson = (text: string, source: string) => {
    let parsed: any;
    try {
      parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.txns)) throw new Error('format');
    } catch (e) {
      Alert.alert('内容不是有效的 yprx 备份', '请确认选择/粘贴的是本 App「导出 JSON」得到的内容。');
      return;
    }
    Alert.alert(
      '用备份恢复',
      `将用 ${source}（${parsed.txns.length} 笔账单）覆盖当前全部分类、账户和账单，确定吗？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '覆盖恢复',
          style: 'destructive',
          onPress: () => {
            replaceData(parsed);
            setPasteOpen(false);
            setJsonText('');
            Alert.alert('恢复成功', `已恢复 ${parsed.txns.length} 笔账单`);
          },
        },
      ],
    );
  };

  const pickJson = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled) return;
      const asset = res.assets[0];
      const text = await new FsFile(asset.uri).text();
      applyJson(text, asset.name ?? '所选文件');
    } catch (e) {
      Alert.alert('读取失败', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header
        title="备份与恢复"
        left={
          <Pressable
            onPress={() => {
              tapHaptic();
              onBack();
            }}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={24} color={t.text} />
          </Pressable>
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <View style={{ paddingHorizontal: 16, marginTop: 4 }}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>自动备份</Text>
                <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }}>
                  {scheduleText}
                </Text>
              </View>
              <Switch
                value={auto}
                onValueChange={(v) => {
                  selectHaptic();
                  setSettings({ backup: { ...data.settings.backup, auto: v } });
                }}
                trackColor={{ false: t.card2, true: `${t.primary}80` }}
                thumbColor={auto ? t.primary : t.sub}
              />
            </View>
            {auto ? (
              <>
                <Text style={{ fontSize: 12, color: t.sub, marginTop: 14, marginBottom: 8 }}>
                  间隔
                </Text>
                <Segmented
                  value={every}
                  onChange={(v) =>
                    setSettings({ backup: { ...data.settings.backup, every: v } })
                  }
                  options={[
                    { value: 'day', label: '每天' },
                    { value: 'week', label: '每周' },
                    { value: 'month', label: '每月' },
                  ]}
                />
              </>
            ) : null}
            <Text style={{ fontSize: 11, color: t.sub, marginTop: 12, lineHeight: 17 }}>
              自动备份只在本机留快照（最多 7 份、总量不超过 8 MB），用于误删 / 误导入后回滚；
              卸载或换机会丢失，长期保存请用下面的「导出 JSON 文件」。
            </Text>
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 12,
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.text }}>本机快照</Text>
              <Text style={{ fontSize: 12, color: t.sub }}>
                {snaps.length ? `${snaps.length} 份 · ${fmtBytes(totalBytes)}` : '暂无'}
              </Text>
            </View>
            <Divider />
            {snaps.length === 0 ? (
              <Text style={{ textAlign: 'center', color: t.sub, fontSize: 13, paddingVertical: 24 }}>
                还没有备份，点下面「立即备份」或等自动备份
              </Text>
            ) : (
              snaps.map((s, i) => (
                <View key={s.key}>
                  {i > 0 ? <Divider /> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        Alert.alert('恢复备份', `用 ${s.day} 的数据覆盖当前数据？`, [
                          { text: '取消', style: 'cancel' },
                          {
                            text: '恢复',
                            style: 'destructive',
                            onPress: async () => {
                              try {
                                tapHaptic();
                                await restoreSnapshot(s.key);
                                Alert.alert('已恢复', `已恢复到 ${s.day} 的备份`);
                              } catch (e) {
                                Alert.alert('恢复失败', '备份文件已损坏');
                              }
                            },
                          },
                        ]);
                      }}
                      style={({ pressed }) => ({
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingLeft: 16,
                        paddingVertical: 12,
                        opacity: pressed ? 0.6 : 1,
                      })}
                    >
                      <Ionicons name="time-outline" size={16} color={t.sub} />
                      <Text style={{ fontSize: 14, color: t.text, marginLeft: 8, flex: 1 }}>
                        {s.day}
                      </Text>
                      <Text style={{ fontSize: 12, color: t.sub }}>
                        {fmtBytes(s.bytes)} · {s.txns} 笔
                      </Text>
                      <Text style={{ fontSize: 13, color: t.primary, marginLeft: 12 }}>恢复</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => removeSnapshot(s)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`删除 ${s.day} 的快照`}
                      style={({ pressed }) => ({
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        opacity: pressed ? 0.5 : 1,
                      })}
                    >
                      <Ionicons name="trash-outline" size={18} color={t.sub} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
            <View style={{ padding: 12 }}>
              <Button
                title="立即备份"
                icon="save-outline"
                onPress={async () => {
                  await backupNow();
                  await refresh();
                  Alert.alert('已备份', '当前数据已存成本机快照');
                }}
              />
            </View>
          </Card>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
          <Text style={{ fontSize: 12, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
            JSON 备份（保存到手机外 / 换机用）
          </Text>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <RowItem
              icon="share-outline"
              title={busy ? '处理中…' : '导出 JSON 文件'}
              value="分享到微信 / 文件"
              onPress={exportJson}
            />
            <Divider />
            <RowItem
              icon="document-attach-outline"
              title="从 JSON 文件恢复"
              onPress={pickJson}
            />
            <Divider />
            <RowItem
              icon="clipboard-outline"
              title="粘贴 JSON 恢复"
              onPress={() => setPasteOpen(true)}
            />
          </Card>
          <Text style={{ fontSize: 11, color: t.sub, marginTop: 8, paddingHorizontal: 4, lineHeight: 17 }}>
            导出的是完整数据（分类、账户、账单、设置），文件名形如 yprx-backup-2026-12-02.json；
            恢复时会整体覆盖当前数据。
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={pasteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPasteOpen(false)}
      >
        <View
          style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'center', padding: 20 }}
        >
          <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 18 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text, marginBottom: 6 }}>
              粘贴 JSON 恢复
            </Text>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 12 }}>
              粘贴「导出 JSON」得到的内容，会覆盖当前全部数据。
            </Text>
            <TextInput
              value={jsonText}
              onChangeText={setJsonText}
              multiline
              textAlignVertical="top"
              placeholder='{"version":7,"txns":[...]}'
              placeholderTextColor={t.sub}
              style={{
                height: 180,
                backgroundColor: t.card2,
                borderRadius: 12,
                padding: 10,
                color: t.text,
                fontSize: 12,
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button
                title="取消"
                kind="ghost"
                style={{ flex: 1 }}
                onPress={() => setPasteOpen(false)}
              />
              <Button
                title="继续"
                style={{ flex: 1 }}
                disabled={!jsonText.trim()}
                onPress={() => applyJson(jsonText, '粘贴的内容')}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
