import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File as FsFile } from 'expo-file-system';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FIELD_DEFS,
  ImportField,
  Mapping,
  Row,
  buildDrafts,
  detectMapping,
  detectSource,
  findHeader,
  headerLabels,
  parseCSV,
} from '../import/csv';
import { useStore } from '../store';
import { planEntities } from '../import/entities';
import { ImportBatch } from '../types';
import { Button, Card, Divider, Header, Screen, Segmented, SheetRow, useTheme } from '../ui';
import { accountName, categoryLabel, money, timeOf } from '../utils';

const PREVIEW_COUNT = 15;

export function ImportScreen({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, importTxns, undoImport, replaceData } = useStore();

  /** bill = 按笔追加 CSV；json = 用完整备份覆盖恢复 */
  const [mode, setMode] = useState<'bill' | 'json'>('bill');
  const [jsonText, setJsonText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fileName, setFileName] = useState<string | undefined>();
  const [source, setSource] = useState('');
  const [headerIndex, setHeaderIndex] = useState(-1);
  const [mapping, setMapping] = useState<Mapping>({});
  const [defaultAccountId, setDefaultAccountId] = useState(data.accounts[0]?.id ?? '');
  const [defaultCategoryId, setDefaultCategoryId] = useState<string | undefined>();
  const [pickField, setPickField] = useState<ImportField | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [reading, setReading] = useState(false);

  const headers = useMemo(
    () => (rows ? headerLabels(rows, headerIndex) : []),
    [rows, headerIndex],
  );

  const result = useMemo(
    () =>
      rows
        ? buildDrafts(rows, headerIndex, mapping, { data, defaultAccountId, defaultCategoryId })
        : null,
    [rows, headerIndex, mapping, data, defaultAccountId, defaultCategoryId],
  );

  const garbled = useMemo(
    () => (rows ? rows.slice(0, 10).some((r) => r.join('').includes('\uFFFD')) : false),
    [rows],
  );

  // 预览真正会新建的账户 / 分类（父分类 + 子分类都算），和导入时保持一致
  const planned = useMemo(
    () => (result ? planEntities(data, result.drafts) : null),
    [result, data],
  );

  const leafCategories = useMemo(
    () =>
      data.categories.filter(
        (c) => !c.archived && !data.categories.some((x) => x.parentId === c.id && !x.archived),
      ),
    [data.categories],
  );

  const loadText = (text: string, name?: string) => {
    const parsed = parseCSV(text);
    if (parsed.length === 0) {
      Alert.alert('没有读到内容', '请确认文件是 CSV 文本，而不是 Excel 或压缩包。');
      return;
    }
    const hi = findHeader(parsed);
    const hs = headerLabels(parsed, hi);
    const src = detectSource(hs);
    setRows(parsed);
    setHeaderIndex(hi);
    setMapping(detectMapping(hs));
    setSource(src);
    setFileName(name);
    setDefaultCategoryId(undefined);
    const guessed = guessAccountId(data.accounts, src);
    if (guessed) setDefaultAccountId(guessed);
  };

  const pickFile = async () => {
    if (reading) return;
    setReading(true);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', '*/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled) return;
      const asset = res.assets[0];
      if (/\.(xlsx|xls|zip|numbers|et)$/i.test(asset.name)) {
        Alert.alert(
          '暂不支持这个格式',
          '微信账单是 XLSX。请用 Excel 打开后另存为「CSV UTF-8」再导入。',
        );
        return;
      }
      const text = await new FsFile(asset.uri).text();
      loadText(text, asset.name);
    } catch (e) {
      Alert.alert(
        '读取失败',
        '请确认是 CSV 文本、未加密；支付宝的 GBK 编码文件请先用 Excel 另存为「CSV UTF-8」。',
      );
    } finally {
      setReading(false);
    }
  };

  const reset = () => {
    setRows(null);
    setFileName(undefined);
    setSource('');
    setHeaderIndex(-1);
    setMapping({});
    setDefaultCategoryId(undefined);
  };

  const chooseColumn = (field: ImportField, index: number | null) => {
    setMapping((prev) => {
      const next: Mapping = { ...prev };
      if (index === null) {
        delete next[field];
      } else {
        for (const key of Object.keys(next) as ImportField[]) {
          if (key !== field && next[key] === index) delete next[key];
        }
        next[field] = index;
      }
      return next;
    });
    setPickField(null);
  };

  const confirmUndo = (batch: ImportBatch) => {
    Alert.alert('撤销导入', `删除这次导入的 ${batch.count} 笔账单？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          const removed = undoImport(batch.id);
          if (!removed) Alert.alert('没有找到对应账单', '可能已经被手动删除。');
        },
      },
    ]);
  };

  const doImport = () => {
    if (!result || result.drafts.length === 0) return;
    const skipped = result.duplicates + result.issues.length;
    const willCats = planned?.categories.length ?? 0;
    const willAccs = planned?.accounts.length ?? 0;
    const created = [
      willCats ? `新建 ${willCats} 个分类` : '',
      willAccs ? `新建 ${willAccs} 个账户` : '',
    ]
      .filter(Boolean)
      .join('、');
    Alert.alert(
      '导入账单',
      `将导入 ${result.drafts.length} 笔${
        result.transfers ? `（含 ${result.transfers} 笔转账）` : ''
      }${created ? `，并自动${created}` : ''}${skipped ? `，跳过 ${skipped} 条` : ''}。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '导入',
          onPress: () => {
            const { id, count, newCategories, newAccounts } = importTxns({
              txns: result.drafts,
              source: source || 'CSV',
              fileName,
              skipped,
            });
            reset();
            const extra = [
              newCategories ? `新建 ${newCategories} 个分类` : '',
              newAccounts ? `新建 ${newAccounts} 个账户` : '',
            ]
              .filter(Boolean)
              .join('、');
            Alert.alert('导入成功', `已导入 ${count} 笔账单${extra ? `，${extra}` : ''}`, [
              { text: '撤销', style: 'destructive', onPress: () => undoImport(id) },
              { text: '好的' },
            ]);
          },
        },
      ],
    );
  };

  const doJsonImport = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.txns)) throw new Error('格式不对');
      replaceData(parsed);
      setJsonText('');
      Alert.alert('恢复成功', `已恢复 ${parsed.txns.length} 笔账单`);
    } catch (e) {
      Alert.alert('恢复失败', '请确认粘贴的是本 App「导出 → JSON」得到的完整内容');
    }
  };

  const pickLabel = pickField
    ? FIELD_DEFS.find((f) => f.key === pickField)?.label ?? ''
    : '';

  const header = (
    <Header
      title="导入"
      left={
        <Pressable onPress={onBack} hitSlop={12}>
          <Ionicons name="chevron-back" size={24} color={t.text} />
        </Pressable>
      }
    />
  );

  const modeSwitch = (
    <View style={{ paddingHorizontal: 16, marginTop: 2, marginBottom: 10 }}>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'bill', label: '账单 CSV' },
          { value: 'json', label: '备份 JSON' },
        ]}
      />
    </View>
  );

  if (mode === 'json') {
    return (
      <Screen>
        {header}
        {modeSwitch}
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
          <View style={{ paddingHorizontal: 16 }}>
            <Card>
              <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>
                用 JSON 备份恢复
              </Text>
              <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 8 }}>
                粘贴之前「导出 → JSON」得到的完整内容。它会用备份里的分类、账户、账单和设置
                整体覆盖当前数据，适合换机或误操作后恢复。
              </Text>
              <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 6 }}>
                和「账单 CSV」的区别：CSV 是按笔追加账单，不会动现有分类和账户；JSON
                是整份数据覆盖。
              </Text>
              <TextInput
                value={jsonText}
                onChangeText={setJsonText}
                multiline
                textAlignVertical="top"
                placeholder='{"version":5,"txns":[...]}'
                placeholderTextColor={t.sub}
                style={{
                  height: 220,
                  backgroundColor: t.card2,
                  borderRadius: 12,
                  padding: 10,
                  marginTop: 12,
                  color: t.text,
                  fontSize: 12,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <Button
                  title="清空"
                  kind="ghost"
                  style={{ flex: 1 }}
                  disabled={!jsonText}
                  onPress={() => setJsonText('')}
                />
                <Button
                  title="恢复并覆盖"
                  icon="cloud-upload-outline"
                  style={{ flex: 1 }}
                  disabled={!jsonText.trim()}
                  onPress={doJsonImport}
                />
              </View>
            </Card>
          </View>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {modeSwitch}
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {rows === null ? (
          <>
            <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
              <Card>
                <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>
                  从其他 App 迁移账单
                </Text>
                <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 8 }}>
                  支持 CSV 文件：本 App 导出、iCost 模板，以及其他记账 App 导出的 CSV（微信/支付宝
                  账单可在电脑上转存为 CSV）。表头会自动识别，识别不准可以手动改列；重复账单会自动跳过。
                </Text>
                <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 6 }}>
                  文件需为 UTF-8 编码。支付宝的 GBK 编码 CSV 请先用 Excel 另存为「CSV UTF-8」。
                </Text>
                <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 6 }}>
                  账单里的账户、分类如果本地没有，导入时会按名字自动创建。带「账户2 / 转入账户」列的账单（如
                  iCost）会直接导成转账，不用再手动补记。
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                  <Button
                    title={reading ? '读取中…' : '选择文件'}
                    icon="document-attach-outline"
                    style={{ flex: 1 }}
                    disabled={reading}
                    onPress={pickFile}
                  />
                  <Button
                    title="粘贴文本"
                    kind="ghost"
                    style={{ flex: 1 }}
                    onPress={() => setPasteOpen(true)}
                  />
                </View>
              </Card>
            </View>

            {data.imports.length > 0 ? (
              <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
                <Text style={{ fontSize: 13, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
                  导入记录
                </Text>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {data.imports.slice(0, 8).map((b, i) => (
                    <View key={b.id}>
                      {i > 0 ? <Divider /> : null}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 16,
                          paddingVertical: 12,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, color: t.text }} numberOfLines={1}>
                            {b.source}
                            {b.fileName ? ` · ${b.fileName}` : ''}
                          </Text>
                          <Text style={{ fontSize: 12, color: t.sub, marginTop: 2 }}>
                            {b.at.slice(0, 10)} · 导入 {b.count} 笔
                            {b.skipped ? ` · 跳过 ${b.skipped}` : ''}
                            {b.newCategories || b.newAccounts
                              ? ` · 新建 ${(b.newCategories ?? 0) + (b.newAccounts ?? 0)} 个分类/账户`
                              : ''}
                          </Text>
                        </View>
                        <Pressable onPress={() => confirmUndo(b)} hitSlop={10}>
                          <Text style={{ fontSize: 13, color: t.danger }}>撤销</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="document-text-outline" size={18} color={t.primary} />
                  <Text style={{ fontSize: 15, fontWeight: '600', color: t.text }}>{source}</Text>
                  {fileName ? (
                    <Text style={{ flex: 1, fontSize: 12, color: t.sub }} numberOfLines={1}>
                      {fileName}
                    </Text>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', marginTop: 12 }}>
                  <Stat label="行数" value={`${result?.total ?? 0}`} />
                  <Stat label="可导入" value={`${result?.drafts.length ?? 0}`} color={t.income} />
                  <Stat label="转账" value={`${result?.transfers ?? 0}`} />
                  <Stat label="重复" value={`${result?.duplicates ?? 0}`} />
                  <Stat label="跳过" value={`${result?.issues.length ?? 0}`} />
                </View>
              </Card>
            </View>

            {garbled ? (
              <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
                <Card style={{ backgroundColor: `${t.danger}12` }}>
                  <Text style={{ fontSize: 12, color: t.danger, lineHeight: 19 }}>
                    文件里出现了乱码，可能是 GBK 编码（支付宝账单常见）。请用 Excel 打开后另存为
                    「CSV UTF-8」再导入。
                  </Text>
                </Card>
              </View>
            ) : null}

            <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
              <Text style={{ fontSize: 13, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
                列映射
              </Text>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                {FIELD_DEFS.map((f, i) => {
                  const index = mapping[f.key];
                  const missing = f.required && index === undefined;
                  return (
                    <View key={f.key}>
                      {i > 0 ? <Divider /> : null}
                      <Pressable
                        onPress={() => setPickField(f.key)}
                        style={({ pressed }) => ({
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 16,
                          minHeight: 46,
                          opacity: pressed ? 0.55 : 1,
                        })}
                      >
                        <Text style={{ width: 108, fontSize: 14, color: t.text }}>{f.label}</Text>
                        <Text
                          style={{
                            flex: 1,
                            fontSize: 13,
                            textAlign: 'right',
                            color: missing ? t.danger : index === undefined ? t.sub : t.text,
                          }}
                          numberOfLines={1}
                        >
                          {index === undefined ? (f.required ? '未选择' : '不导入') : headers[index]}
                        </Text>
                        <Ionicons name="chevron-forward" size={14} color={t.line} style={{ marginLeft: 6 }} />
                      </Pressable>
                    </View>
                  );
                })}
              </Card>
            </View>

            <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
              <Text style={{ fontSize: 13, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
                缺省设置
              </Text>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <Pressable
                  onPress={() => setAccountOpen(true)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 46 }}
                >
                  <Text style={{ flex: 1, fontSize: 14, color: t.text }}>
                    账单没写账户时记到
                  </Text>
                  <Text style={{ fontSize: 13, color: t.primary, marginRight: 6 }}>
                    {defaultAccountId ? accountName(data, defaultAccountId) : '未选择'}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={t.line} />
                </Pressable>
                <Divider />
                <Pressable
                  onPress={() => setCategoryOpen(true)}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 46 }}
                >
                  <Text style={{ flex: 1, fontSize: 14, color: t.text }}>
                    账单没写分类时记到
                  </Text>
                  <Text style={{ fontSize: 13, color: t.primary, marginRight: 6 }}>
                    {defaultCategoryId ? categoryLabel(data, defaultCategoryId) : '未分类'}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={t.line} />
                </Pressable>
              </Card>
              <Text style={{ fontSize: 11, color: t.sub, marginTop: 6, paddingHorizontal: 4 }}>
                只对「整列留空」生效；写了名字但本地没有的账户和分类会自动创建。
              </Text>
            </View>

            {planned && (planned.categories.length > 0 || planned.accounts.length > 0) ? (
              <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
                <Card>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="add-circle-outline" size={16} color={t.primary} />
                    <Text style={{ fontSize: 13, fontWeight: '600', color: t.text }}>
                      导入时会自动新建 {planned.categories.length} 个分类、
                      {planned.accounts.length} 个账户
                    </Text>
                  </View>
                  {planned.categories.length > 0 ? (
                    <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 6 }}>
                      分类：{listNames(planned.categories.map((c) => c.name))}
                    </Text>
                  ) : null}
                  {planned.accounts.length > 0 ? (
                    <Text style={{ fontSize: 12, color: t.sub, lineHeight: 19, marginTop: 4 }}>
                      账户：{listNames(planned.accounts.map((a) => a.name))}
                    </Text>
                  ) : null}
                  <Text style={{ fontSize: 11, color: t.sub, marginTop: 6 }}>
                    导入后可以在「分类管理」和「资产」里改名或隐藏。
                  </Text>
                </Card>
              </View>
            ) : null}

            {result && result.drafts.length > 0 ? (
              <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
                <Text style={{ fontSize: 13, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
                  预览（前 {Math.min(PREVIEW_COUNT, result.drafts.length)} 笔）
                </Text>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {result.drafts.slice(0, PREVIEW_COUNT).map((d, i) => (
                    <View key={`${d.occurredAt}-${i}`}>
                      {i > 0 ? <Divider /> : null}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 16,
                          paddingVertical: 10,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, color: t.text }} numberOfLines={1}>
                            {d.type === 'transfer'
                              ? '转账'
                              : d.categoryId
                                ? categoryLabel(data, d.categoryId)
                                : d.categoryName ?? '未分类'}
                            {d.type !== 'transfer' && !d.categoryId && d.categoryName
                              ? '（新建）'
                              : ''}
                          </Text>
                          <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }} numberOfLines={1}>
                            {d.occurredAt.slice(0, 10)} {timeOf(d.occurredAt)} ·{' '}
                            {d.accountId ? accountName(data, d.accountId) : d.accountName}
                            {!d.accountId && d.accountName ? '（新建）' : ''}
                            {d.type === 'transfer' ? (
                              <>
                                {' → '}
                                {d.toAccountId ? accountName(data, d.toAccountId) : d.toAccountName}
                                {!d.toAccountId && d.toAccountName ? '（新建）' : ''}
                              </>
                            ) : null}
                            {d.note ? ` · ${d.note}` : ''}
                          </Text>
                        </View>
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: '600',
                            color: d.type === 'expense' ? t.text : d.type === 'income' ? t.income : t.sub,
                          }}
                        >
                          {d.type === 'expense' ? '-' : d.type === 'income' ? '+' : ''}
                          {money(d.amount)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {result && result.issues.length > 0 ? (
              <View style={{ paddingHorizontal: 16, marginTop: 14 }}>
                <Text style={{ fontSize: 13, color: t.sub, marginBottom: 8, paddingHorizontal: 4 }}>
                  跳过的行
                </Text>
                <Card style={{ padding: 0, overflow: 'hidden' }}>
                  {result.issues.slice(0, 8).map((issue, i) => (
                    <View key={`${issue.row}-${i}`}>
                      {i > 0 ? <Divider /> : null}
                      <View style={{ paddingHorizontal: 16, paddingVertical: 9 }}>
                        <Text style={{ fontSize: 12, color: t.sub }}>
                          第 {issue.row} 行 · {issue.reason}
                        </Text>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            <View style={{ paddingHorizontal: 16, marginTop: 18, gap: 10 }}>
              <Button
                title={`导入 ${result?.drafts.length ?? 0} 笔`}
                icon="checkmark-circle-outline"
                disabled={!result || result.drafts.length === 0}
                onPress={doImport}
              />
              <Button title="重新选择文件" kind="ghost" onPress={reset} />
            </View>
          </>
        )}
      </ScrollView>

      {/* 粘贴文本 */}
      <Modal visible={pasteOpen} transparent animationType="fade" onRequestClose={() => setPasteOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 18 }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: t.text, marginBottom: 6 }}>
              粘贴 CSV 内容
            </Text>
            <Text style={{ fontSize: 12, color: t.sub, marginBottom: 12 }}>
              把 CSV 文本粘贴进来，第一行通常是表头。
            </Text>
            <TextInput
              value={pasteText}
              onChangeText={setPasteText}
              multiline
              textAlignVertical="top"
              placeholder="日期,类型,分类,账户,金额,备注"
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
                title="解析"
                style={{ flex: 1 }}
                disabled={!pasteText.trim()}
                onPress={() => {
                  setPasteOpen(false);
                  loadText(pasteText);
                  setPasteText('');
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* 选列 */}
      <Sheet
        visible={pickField !== null}
        title={`「${pickLabel}」对应哪一列`}
        onClose={() => setPickField(null)}
      >
        {pickField ? (
          <>
            <SheetRow
              label="不导入"
              active={mapping[pickField] === undefined}
              onPress={() => chooseColumn(pickField, null)}
            />
            {headers.map((h, i) => (
              <SheetRow
                key={`${h}-${i}`}
                label={h}
                active={mapping[pickField] === i}
                onPress={() => chooseColumn(pickField, i)}
              />
            ))}
          </>
        ) : null}
      </Sheet>

      {/* 默认账户 */}
      <Sheet visible={accountOpen} title="选择默认账户" onClose={() => setAccountOpen(false)}>
        {data.accounts
          .filter((a) => !a.hidden)
          .map((a) => (
            <SheetRow
              key={a.id}
              label={a.name}
              active={a.id === defaultAccountId}
              onPress={() => {
                setDefaultAccountId(a.id);
                setAccountOpen(false);
              }}
            />
          ))}
      </Sheet>

      {/* 默认分类 */}
      <Sheet visible={categoryOpen} title="选择默认分类" onClose={() => setCategoryOpen(false)}>
        <SheetRow
          label="未分类"
          active={!defaultCategoryId}
          onPress={() => {
            setDefaultCategoryId(undefined);
            setCategoryOpen(false);
          }}
        />
        {leafCategories.map((c) => (
          <SheetRow
            key={c.id}
            label={categoryLabel(data, c.id)}
            active={c.id === defaultCategoryId}
            onPress={() => {
              setDefaultCategoryId(c.id);
              setCategoryOpen(false);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}

function guessAccountId(
  accounts: { id: string; type: string }[],
  source: string,
): string | undefined {
  if (source.includes('微信')) return accounts.find((a) => a.type === 'wechat')?.id;
  if (source.includes('支付宝')) return accounts.find((a) => a.type === 'alipay')?.id;
  return accounts[0]?.id;
}

function listNames(names: string[]): string {
  const head = names.slice(0, 6).join('、');
  return names.length > 6 ? `${head} 等 ${names.length} 个` : head;
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 18, fontWeight: '700', color: color ?? t.text }}>{value}</Text>
      <Text style={{ fontSize: 11, color: t.sub, marginTop: 2 }}>{label}</Text>
    </View>
  );
}

function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' }}>
        <View
          style={{
            backgroundColor: t.card,
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            paddingTop: 16,
            paddingBottom: insets.bottom + 12,
            maxHeight: '72%',
          }}
        >
          <Text style={{ textAlign: 'center', fontSize: 16, fontWeight: '600', color: t.text }}>
            {title}
          </Text>
          <ScrollView style={{ marginTop: 8 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

