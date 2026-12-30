import { buildDrafts, detectMapping, detectSource, findHeader, headerLabels, parseCSV } from '../src/import/csv.ts';
import { planEntities, splitCategoryPath, suggestAccountType } from '../src/import/entities.ts';
import { evaluateAmount, toCSV } from '../src/utils.ts';
import type { AppData } from '../src/types.ts';

function dataWith(txns: AppData['txns'] = []): AppData {
  const cats = [
    { id: 'c1', name: '餐饮', type: 'expense' as const, icon: 'x', color: '#f00', sort: 0 },
    { id: 'c1a', name: '午餐', type: 'expense' as const, icon: 'x', color: '#f00', sort: 0, parentId: 'c1' },
    { id: 'c1b', name: '外卖', type: 'expense' as const, icon: 'x', color: '#f00', sort: 1, parentId: 'c1' },
    { id: 'c2', name: '工资', type: 'income' as const, icon: 'x', color: '#0f0', sort: 0 },
  ];
  const accounts = [
    { id: 'a_wechat', name: '微信', type: 'wechat' as const, initialBalance: 0, hidden: false, sort: 0 },
    { id: 'a_alipay', name: '支付宝', type: 'alipay' as const, initialBalance: 0, hidden: false, sort: 1 },
    { id: 'a_cash', name: '现金', type: 'cash' as const, initialBalance: 0, hidden: false, sort: 2 },
  ];
  return { version: 9, settings: { theme: 'system', currency: 'CNY', timePrecision: 'day' as const, backup: { auto: true, every: 'day' as const }, showArchivedAccounts: false }, categories: cats, accounts, txns, imports: [] };
}

let failed = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  if (!ok) {
    failed += 1;
    console.log(`FAIL ${name}`, extra ?? '');
  } else {
    console.log(`ok   ${name}`);
  }
}

/* 1. 本 App 导出 CSV */
{
  const text = [
    '日期,类型,分类,账户,金额,备注',
    '2026-01-02 12:30,支出,餐饮·午餐,微信,-25.50,公司楼下',
    '2026-01-03 09:00,收入,工资,银行卡,10000.00,1月工资',
    '2026-01-04 10:00,转账,转账,微信,100.00,转出',
    '"2026-01-05 08:15",支出,餐饮·外卖,现金,"-12.00","带,逗号的备注"',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const headers = headerLabels(rows, hi);
  const map = detectMapping(headers);
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('own/header', hi === 0, hi);
  check('own/source', detectSource(headers) === '本 App 导出', detectSource(headers));
  check('own/drafts', res.drafts.length === 3, res.drafts.length);
  check(
    'own/transfer-needs-to-account',
    res.issues.some((i) => i.reason.includes('转入账户')),
    res.issues,
  );
  check('own/note-comma', res.drafts.some((d) => d.note === '带,逗号的备注'), res.drafts);
  check('own/expense-account', res.drafts[0]?.accountId === 'a_wechat', res.drafts[0]);
  check('own/cat-label', res.drafts[0]?.categoryId === 'c1a', res.drafts[0]);
  check('own/amount', res.drafts[0]?.amount === 2550, res.drafts[0]);
  check('own/income-account-new', res.drafts[1]?.accountId === '' && res.drafts[1]?.accountName === '银行卡', res.drafts[1]);
  check('own/new-accounts', res.newAccounts.length === 1 && res.newAccounts[0] === '银行卡', res.newAccounts);
}

/* 2. 微信账单 CSV（带前置说明行） */
{
  const text = [
    '微信支付账单明细,,,,,,,,,,',
    '微信昵称：[张三],,,,,,,,,,',
    '起始时间：[2026-01-01 00:00:00] 终止时间：[2026-01-31 23:59:59],,,,,,,,,,',
    '导出类型：[全部],,,,,,,,,,',
    ',,,,,,,,,,',
    '交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注',
    '2026-01-02 12:30:00,商户消费,美团,外卖,支出,¥25.50,零钱,支付成功,4200001,123456,午饭',
    '2026-01-03 08:00:00,转账,张三,转账,不计收支,¥100.00,零钱,已转账,4200002,,',
    '2026-01-04 09:00:00,退款,美团,退款,收入,¥25.50,零钱,已到账,4200003,,',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const headers = headerLabels(rows, hi);
  const map = detectMapping(headers);
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_wechat' });
  check('wx/header', hi === 4, hi);
  check('wx/source', detectSource(headers) === '微信账单', detectSource(headers));
  check('wx/drafts', res.drafts.length === 2, res.drafts.length);
  check('wx/neutral-skip', res.issues.some((i) => i.reason === '不计收支'), res.issues);
  check('wx/note', res.drafts[0]?.note === '午饭', res.drafts[0]);
  check('wx/sourceId', res.drafts[0]?.sourceId === '4200001', res.drafts[0]);
  check('wx/income', res.drafts[1]?.type === 'income', res.drafts[1]);
}

/* 3. iCost 模板 */
{
  const text = [
    '日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币,标签',
    '2026/1/2 12:30,支出,40,餐饮,午餐,支付宝,,米饭,CNY,',
    '2026年1月3日 09:00,收入,1000,工资,,银行卡,,工资,CNY,',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const headers = headerLabels(rows, hi);
  const map = detectMapping(headers);
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('icost/source', detectSource(headers) === 'iCost 模板', detectSource(headers));
  check('icost/drafts', res.drafts.length === 2, res.drafts.length);
  check('icost/cat', res.drafts[0]?.categoryId === 'c1a', res.drafts[0]);
  check('icost/account', res.drafts[0]?.accountId === 'a_alipay', res.drafts[0]);
  check('icost/cn-date', res.drafts[1]?.occurredAt.startsWith('2026-01-03'), res.drafts[1]);
}

/* 4. 去重：同一文件导两次 / 与已有账单重复 */
{
  const text = [
    '交易时间,收/支,金额,备注',
    '2026-02-01 10:00:00,支出,18.00,咖啡',
    '2026-02-01 10:00:00,支出,18.00,咖啡',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const map = detectMapping(headerLabels(rows, hi));
  const base = dataWith();
  const first = buildDrafts(rows, hi, map, { data: base, defaultAccountId: 'a_cash' });
  check('dedupe/in-file', first.drafts.length === 1 && first.duplicates === 1, first);

  const txn = {
    id: 't1',
    type: 'expense' as const,
    amount: 1800,
    accountId: 'a_cash',
    note: '咖啡',
    occurredAt: first.drafts[0].occurredAt,
    createdAt: '',
    updatedAt: '',
  };
  const second = buildDrafts(rows, hi, map, {
    data: { ...base, txns: [txn] },
    defaultAccountId: 'a_cash',
  });
  check('dedupe/existing', second.drafts.length === 0 && second.duplicates === 2, second);
}

/* 5. 无表头 / 缺列 */
{
  const rows = parseCSV('2026-03-01 08:00,支出,10\n2026-03-02 08:00,支出,20');
  const hi = findHeader(rows);
  check('noheader/idx', hi === -1, hi);
  const map = detectMapping(headerLabels(rows, hi));
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('noheader/issue', res.drafts.length === 0 && res.issues.length > 0, res);
}

/* 6. 金额与日期边界 */
{
  check('amount/negative', JSON.stringify(parseCSV('a,b\n"1,234.50",-¥3.20')[1]) === '["1,234.50","-¥3.20"]');
  const rows = parseCSV('日期,金额\n2026-04-01,¥0.10');
  const res = buildDrafts(rows, 0, detectMapping(headerLabels(rows, 0)), {
    data: dataWith(),
    defaultAccountId: 'a_cash',
  });
  check('amount/fen', res.drafts[0]?.amount === 10, res.drafts[0]);
}

/* 7. 对不上名字的分类 / 账户：不再兜底，交给导入时自动创建 */
{
  const text = [
    '日期,类型,分类,账户,金额,备注',
    '2026-05-01 12:00,支出,餐饮·夜宵,招行信用卡,-32.00,烧烤',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const map = detectMapping(headerLabels(rows, hi));
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('auto/draft-kept', res.drafts.length === 1, res);
  check(
    'auto/category-name',
    res.drafts[0]?.categoryId === undefined && res.drafts[0]?.categoryName === '餐饮·夜宵',
    res.drafts[0],
  );
  check(
    'auto/account-name',
    res.drafts[0]?.accountId === '' && res.drafts[0]?.accountName === '招行信用卡',
    res.drafts[0],
  );
  check('auto/new-categories', res.newCategories.join() === '餐饮·夜宵', res.newCategories);
  check('auto/new-accounts', res.newAccounts.join() === '招行信用卡', res.newAccounts);

  const plan = planEntities(dataWith(), res.drafts);
  check(
    'auto/plan-accounts',
    plan.accounts.length === 1 && plan.accounts[0].name === '招行信用卡',
    plan.accounts,
  );
  check('auto/account-type', plan.accounts[0]?.type === 'credit', plan.accounts[0]);
  check(
    'auto/plan-category',
    plan.categories.length === 1 &&
      plan.categories[0].name === '夜宵' &&
      plan.categories[0].parentId === 'c1' &&
      plan.categories[0].color === '#f00',
    plan.categories,
  );
  check(
    'auto/plan-resolved',
    plan.resolved[0].accountId === plan.accounts[0]?.id &&
      plan.resolved[0].categoryId === plan.categories[0]?.id,
    plan.resolved,
  );
}

/* 8. 同一个新账户只建一次；新建分类区分父/子，已存在的复用 */
{
  const plan = planEntities(dataWith(), [
    { type: 'expense', amount: 1, occurredAt: '2026-06-01T00:00:00.000Z', accountId: '', accountName: '招行信用卡', note: '' },
    { type: 'expense', amount: 2, occurredAt: '2026-06-02T00:00:00.000Z', accountId: '', accountName: '招行信用卡', note: '' },
    { type: 'expense', amount: 3, occurredAt: '2026-06-03T00:00:00.000Z', accountId: 'a_cash', categoryName: '交通', note: '' },
    { type: 'income', amount: 4, occurredAt: '2026-06-04T00:00:00.000Z', accountId: 'a_cash', categoryName: '工资', note: '' },
  ]);
  check('plan/dedupe-account', plan.accounts.length === 1, plan.accounts);
  check(
    'plan/same-account-id',
    plan.resolved[0].accountId === plan.resolved[1].accountId && !!plan.resolved[0].accountId,
    plan.resolved,
  );
  check(
    'plan/new-root',
    plan.categories.some((c) => c.name === '交通' && !c.parentId && c.type === 'expense'),
    plan.categories,
  );
  check(
    'plan/existing-cat-reused',
    plan.resolved[3].categoryId === 'c2' && !plan.categories.some((c) => c.name === '工资'),
    { resolved: plan.resolved[3], cats: plan.categories },
  );
}

/* 9. 去重键要区分「待新建的不同账户」 */
{
  const text = [
    '日期,类型,金额,账户,备注',
    '2026-06-01 10:00,支出,18.00,现金,咖啡',
    '2026-06-01 10:00,支出,18.00,招行信用卡,咖啡',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const map = detectMapping(headerLabels(rows, hi));
  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('dedupe/different-new-account', res.drafts.length === 2 && res.duplicates === 0, res);
}

/* 10. 辅助函数 */
{
  check('helper/split', splitCategoryPath('餐饮/午餐').join('|') === '餐饮|午餐', splitCategoryPath('餐饮/午餐'));
  check('helper/split-empty', splitCategoryPath(' 餐饮 ').join('|') === '餐饮', splitCategoryPath(' 餐饮 '));
  check('helper/type-wechat', suggestAccountType('微信零钱') === 'wechat', suggestAccountType('微信零钱'));
  check('helper/type-credit', suggestAccountType('招商银行信用卡') === 'credit', suggestAccountType('招商银行信用卡'));
  check('helper/type-debit', suggestAccountType('工资卡') === 'debit', suggestAccountType('工资卡'));
  check('helper/type-other', suggestAccountType('某宝') === 'other', suggestAccountType('某宝'));
  check('helper/type-yuebao', suggestAccountType('余额宝') === 'yuebao', suggestAccountType('余额宝'));
  check('helper/type-yulibao', suggestAccountType('余利宝') === 'yulibao', suggestAccountType('余利宝'));
  check('helper/type-xiaohebao', suggestAccountType('小荷包') === 'xiaohebao', suggestAccountType('小荷包'));
  check('helper/type-mayi', suggestAccountType('蚂蚁财富') === 'mayi', suggestAccountType('蚂蚁财富'));
  check('helper/type-wechat-lqt', suggestAccountType('微信零钱通') === 'wechat_lqt', suggestAccountType('微信零钱通'));
  check('helper/type-tencent-lct', suggestAccountType('腾讯理财通') === 'tencent_lct', suggestAccountType('腾讯理财通'));
  check('helper/type-qq', suggestAccountType('QQ钱包') === 'qq', suggestAccountType('QQ钱包'));
  check('helper/type-douyin', suggestAccountType('抖音钱包') === 'douyin', suggestAccountType('抖音钱包'));
  check('helper/type-pdd', suggestAccountType('多多钱包') === 'pdd', suggestAccountType('多多钱包'));
}

/* 10.1 账户类型细分：导入自动建的账户能拿到对应类型 */
{
  const plan = planEntities(dataWith(), [
    { type: 'expense', amount: 1, occurredAt: '2026-07-01T00:00:00.000Z', accountId: '', accountName: '余额宝', note: '' },
    { type: 'expense', amount: 2, occurredAt: '2026-07-02T00:00:00.000Z', accountId: '', accountName: '微信零钱通', note: '' },
    { type: 'expense', amount: 3, occurredAt: '2026-07-03T00:00:00.000Z', accountId: '', accountName: '招商银行储蓄卡', note: '' },
  ]);
  check('newtype/yuebao', plan.accounts.find((a) => a.name === '余额宝')?.type === 'yuebao', plan.accounts);
  check('newtype/wechat-lqt', plan.accounts.find((a) => a.name === '微信零钱通')?.type === 'wechat_lqt', plan.accounts);
  check('newtype/bank-debit', plan.accounts.find((a) => a.name === '招商银行储蓄卡')?.type === 'debit', plan.accounts);
  check('newtype/bank-id', plan.accounts.find((a) => a.name === '招商银行储蓄卡')?.bank === 'cmb', plan.accounts);
}

/* 13. 导出 CSV：iCost 模板列（日期 / 类型 / 金额 / 一级分类 / 二级分类 / 账户1 / 账户2 / 备注 / 货币 / 标签） */
{
  const base = dataWith();
  const data: AppData = {
    ...base,
    txns: [
      {
        id: 't_expense',
        type: 'expense',
        amount: 4050,
        categoryId: 'c1a',
        accountId: 'a_alipay',
        note: '吃饭（早餐）',
        occurredAt: new Date(2026, 11, 20, 9, 5, 7).toISOString(),
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 't_transfer',
        type: 'transfer',
        amount: 100000,
        accountId: 'a_wechat',
        toAccountId: 'a_alipay',
        note: '转入',
        occurredAt: new Date(2026, 11, 21, 10, 0, 0).toISOString(),
        createdAt: '',
        updatedAt: '',
      },
    ],
  };
  const rows = parseCSV(toCSV(data));
  check('export/header', rows[0].join('|') === '日期|类型|金额|一级分类|二级分类|账户1|账户2|备注|货币|标签', rows[0]);
  check('export/count', rows.length === 3, rows.length);
  check('export/expense', rows[1].join('|') === '2026年12月20日 09:05:07|支出|40.50|餐饮|午餐|支付宝||吃饭（早餐）|CNY|', rows[1]);
  check('export/transfer', rows[2].join('|') === '2026年12月21日 10:00:00|转账|1000.00|其他||微信|支付宝|转入|CNY|', rows[2]);
  const again = buildDrafts(parseCSV(toCSV(data)), 0, detectMapping(rows[0]), {
    data: dataWith(),
    defaultAccountId: 'a_cash',
  });
  check('export/roundtrip', again.drafts.length === 2, again);
}

/* 11. 归档的分类同名再次出现 → 重新启用，而不是新建重名分类 */
{
  const base = dataWith();
  const data: AppData = {
    ...base,
    categories: [
      ...base.categories,
      { id: 'c_dead', name: '旧分类', type: 'expense', icon: 'x', color: '#00f', sort: 9, archived: true },
      { id: 'c1x', name: '夜宵', type: 'expense', icon: 'x', color: '#f00', sort: 9, parentId: 'c1', archived: true },
    ],
  };
  const plan = planEntities(data, [
    { type: 'expense', amount: 1, occurredAt: '2026-07-01T00:00:00.000Z', accountId: 'a_cash', categoryName: '旧分类', note: '' },
    { type: 'expense', amount: 2, occurredAt: '2026-07-02T00:00:00.000Z', accountId: 'a_cash', categoryName: '餐饮·夜宵', note: '' },
  ]);
  check(
    'revive/root',
    plan.revived.some((c) => c.id === 'c_dead') && plan.resolved[0].categoryId === 'c_dead',
    plan,
  );
  check(
    'revive/child',
    plan.revived.some((c) => c.id === 'c1x') && plan.resolved[1].categoryId === 'c1x',
    plan,
  );
  check('revive/no-new', plan.categories.length === 0, plan.categories);
  check('revive/flag', plan.revived.every((c) => !c.archived), plan.revived);
}

/* 12. 转账：账户1 → 账户2（iCost 格式） */
{
  const text = [
    '日期,类型,金额,一级分类,二级分类,账户1,账户2,备注,货币',
    '2025/10/02 20:42:00,转账,30,转账,,交通银行0707,微信零钱,转账备注,CNY',
    '2025/10/03 10:00:00,转账,12,转账,,现金,微信,已有账户,CNY',
  ].join('\n');
  const rows = parseCSV(text);
  const hi = findHeader(rows);
  const headers = headerLabels(rows, hi);
  const map = detectMapping(headers);
  check('transfer/mapping', map.account === 5 && map.toAccount === 6, map);

  const res = buildDrafts(rows, hi, map, { data: dataWith(), defaultAccountId: 'a_cash' });
  check('transfer/drafts', res.drafts.length === 2 && res.transfers === 2, res);
  check(
    'transfer/from',
    res.drafts[0].type === 'transfer' &&
      res.drafts[0].accountId === '' &&
      res.drafts[0].accountName === '交通银行0707',
    res.drafts[0],
  );
  check('transfer/to-new', res.drafts[0].toAccountName === '微信零钱', res.drafts[0]);
  check(
    'transfer/no-category',
    res.drafts[0].categoryId === undefined && res.drafts[0].categoryName === undefined,
    res.drafts[0],
  );
  check(
    'transfer/existing-accounts',
    res.drafts[1].accountId === 'a_cash' && res.drafts[1].toAccountId === 'a_wechat',
    res.drafts[1],
  );
  check(
    'transfer/new-accounts',
    res.newAccounts.includes('交通银行0707') && res.newAccounts.includes('微信零钱'),
    res.newAccounts,
  );

  const plan = planEntities(dataWith(), res.drafts);
  check('transfer/plan-accounts', plan.accounts.length === 2, plan.accounts);
  check(
    'transfer/plan-resolved',
    !!plan.resolved[0].accountId &&
      !!plan.resolved[0].toAccountId &&
      plan.resolved[0].categoryId === undefined,
    plan.resolved,
  );
  check(
    'transfer/bank',
    plan.accounts.find((a) => a.name === '交通银行0707')?.bank === 'bocom',
    plan.accounts,
  );
}

/* 6. 记账金额算式 */
{
  check('amount/plain', evaluateAmount('12.5') === 1250, evaluateAmount('12.5'));
  check('amount/plus-times', evaluateAmount('12+3×2') === 1800, evaluateAmount('12+3×2'));
  check('amount/minus-divide', evaluateAmount('10-4÷2') === 800, evaluateAmount('10-4÷2'));
  check('amount/divide-zero', evaluateAmount('1÷0') === 0, evaluateAmount('1÷0'));
  check('amount/trailing-operator', evaluateAmount('12+') === 0, evaluateAmount('12+'));
  check('amount/empty', evaluateAmount('') === 0, evaluateAmount(''));
}

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log('\nall passed');
