import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { suggestAccountType } from './accountTypes';
import { Account, AppData, BackupEvery, Category, ImportBatch, Settings, Txn } from './types';
import { newId, childIcon, seedChildrenFor, seedData } from './seed';
import type { DraftTxn } from './import/csv';
import { planEntities } from './import/entities';
import { ymd } from './utils';

const KEY = 'jz:data:v1';
const SNAP = 'jz:snap:';
/** 最多保留的份数 */
const MAX_SNAPS = 7;
/** 快照总占用上限：超过就从最旧的开始删 */
const SNAP_BUDGET = 8 * 1024 * 1024;

/** 粗略估算 UTF-8 字节数（中文按 3 字节），避免为了显示大小引入依赖 */
function byteSize(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : 3;
  }
  return bytes;
}

function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  );
}

/** 按设置的间隔判断今天该不该存快照 */
function backupDue(latestDay: string | undefined, every: BackupEvery): boolean {
  if (!latestDay) return true;
  const days = daysBetween(latestDay, ymd(new Date()));
  if (every === 'day') return days >= 1;
  if (every === 'week') return days >= 7;
  return days >= 30;
}

/** v1 → v2：给默认父分类补上二级分类（只补一次） */
function upgradeCategories(data: AppData) {
  const parents = data.categories.filter((c) => !c.parentId && !c.archived);
  for (const p of parents) {
    if (data.categories.some((c) => c.parentId === p.id)) continue;
    const names = seedChildrenFor(p.type, p.name);
    if (!names.length) continue;
    names.forEach((name, i) => {
      data.categories.push({
        id: newId('cat'),
        name,
        type: p.type,
        icon: childIcon(name, p.icon),
        color: p.color,
        sort: i,
        parentId: p.id,
      });
    });
  }
}

/** v2 → v3：给默认子分类换上各自的图标 */
function refreshChildIcons(data: AppData) {
  data.categories = data.categories.map((c) => {
    if (!c.parentId) return c;
    const parent = data.categories.find((p) => p.id === c.parentId);
    const icon = childIcon(c.name, c.icon);
    return icon === c.icon ? c : { ...c, icon, color: c.color ?? parent?.color };
  });
}

/** v7 → v8：按账户名补上余额宝 / 微信零钱通等更细的账户类型，让图标能对上 */
function refreshAccountTypes(data: AppData) {
  data.accounts = data.accounts.map((a) => {
    const guessed = suggestAccountType(a.name);
    return guessed !== 'other' && guessed !== a.type ? { ...a, type: guessed } : a;
  });
}

function migrate(raw: any): AppData {
  const base = seedData();
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.txns)) return base;
  const accountList: any[] =
    Array.isArray(raw.accounts) && raw.accounts.length ? raw.accounts : base.accounts;
  const data: AppData = {
    version: 9,
    settings: {
      ...base.settings,
      ...(raw.settings ?? {}),
      // v6 → v7：记账时间精度，老数据默认只记日期
      timePrecision: raw.settings?.timePrecision === 'minute' ? 'minute' : 'day',
      // 老数据没有 backup 字段，补默认值（每天自动备份）
      backup: { ...base.settings.backup, ...(raw.settings?.backup ?? {}) },
      // v8 → v9：账本「全部账户」默认不显示已归档账户的记录
      showArchivedAccounts: raw.settings?.showArchivedAccounts === true,
    },
    categories:
      Array.isArray(raw.categories) && raw.categories.length ? raw.categories : base.categories,
    accounts: accountList
      .filter((a: any) => a && typeof a === 'object')
      .map((a: any) => ({ ...a, archived: !!a.archived })),
    txns: raw.txns.filter((t: any) => t && typeof t.amount === 'number'),
    imports: Array.isArray(raw.imports)
      ? raw.imports.filter((b: any) => b && typeof b.id === 'string' && Array.isArray(b.txnIds))
      : [],
  };
  const from = raw.version ?? 1;
  if (from < 2) upgradeCategories(data);
  if (from < 3) refreshChildIcons(data);
  // v3 → v4：账单多了 sourceId / importId（可选，不用迁移）
  // v4 → v5：账户多了可选的 bank 字段
  // v5 → v6：设置多了 backup（自动备份开关 / 间隔），老数据用默认值
  // v6 → v7：账户多了 archived（归档）字段，设置多了 timePrecision
  // v7 → v8：账户类型细分（余额宝 / 余利宝 / 微信零钱通等），按账户名补类型
  // v8 → v9：设置多了 showArchivedAccounts（账本全部账户是否显示已归档账户）
  if (from < 8) refreshAccountTypes(data);
  return data;
}

type StoreValue = {
  data: AppData;
  ready: boolean;
  addTxn: (input: Omit<Txn, 'id' | 'createdAt' | 'updatedAt'>) => Txn;
  updateTxn: (id: string, patch: Partial<Txn>) => void;
  deleteTxn: (id: string) => Txn | undefined;
  restoreTxn: (t: Txn) => void;
  addCategory: (input: Omit<Category, 'id' | 'sort'>) => void;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  removeCategory: (id: string) => 'deleted' | 'archived';
  moveCategory: (id: string, dir: -1 | 1) => void;
  /** 拖拽排序：把分类插入到同级列表（不含被拖项）的 index 位置 */
  moveCategoryTo: (id: string, index: number) => void;
  addAccount: (input: Omit<Account, 'id' | 'sort'>) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  removeAccount: (id: string) => 'deleted' | 'archived';
  /** 拖拽排序：把账户插入到有效账户列表（不含被拖项）的 index 位置 */
  moveAccountTo: (id: string, index: number) => void;
  setSettings: (patch: Partial<Settings>) => void;
  replaceData: (d: AppData) => void;
  importTxns: (input: {
    txns: DraftTxn[];
    source: string;
    fileName?: string;
    skipped: number;
  }) => { id: string; count: number; newCategories: number; newAccounts: number };
  undoImport: (id: string) => number;
  listSnapshots: () => Promise<{ key: string; day: string; bytes: number; txns: number }[]>;
  restoreSnapshot: (key: string) => Promise<void>;
  /** 直接删掉一份本机快照 */
  deleteSnapshot: (key: string) => Promise<void>;
  backupNow: () => Promise<void>;
};

const Ctx = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => seedData());
  const [ready, setReady] = useState(false);
  const ref = useRef<AppData>(data);
  ref.current = data;
  /** 今天是否已经检查过快照（避免每次改动都读 AsyncStorage） */
  const snapDayRef = useRef<string>('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw && alive) setData(migrate(JSON.parse(raw)));
      } catch (e) {
        console.warn('load failed', e);
      }
      if (alive) setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  /** 写快照：按设置的间隔（每天/每周/每月）；内容一样就跳过；份数或体积超限删最旧的 */
  const writeSnap = useCallback(async (d: AppData, opts?: { force?: boolean }) => {
    const force = opts?.force ?? false;
    const today = ymd(new Date());
    const key = `${SNAP}${today}`;
    if (!force) {
      // 同一次启动、同一天只检查一次，避免每次改动都去读快照
      if (snapDayRef.current === today) return;
      snapDayRef.current = today;
      if (!d.settings.backup.auto) return;
    }
    const exists = await AsyncStorage.getItem(key);
    if (exists && !force) return;
    const json = JSON.stringify(d);
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(SNAP)).sort();
    if (!force) {
      const latest = keys.filter((k) => k !== key).pop();
      const latestDay = latest ? latest.slice(SNAP.length) : undefined;
      if (!backupDue(latestDay, d.settings.backup.every)) return;
    }
    const lastKey = [...keys].reverse().find((k) => k !== key);
    if (lastKey) {
      const last = await AsyncStorage.getItem(lastKey);
      // 内容和上一份完全一样（比如撤销回原状），没必要再存一份
      if (last === json) return;
    }
    await AsyncStorage.setItem(key, json);
    const fresh = [...keys, key].sort();
    const pairs = await AsyncStorage.multiGet(fresh);
    let total = 0;
    const dead: string[] = [];
    // 从新到旧累计，超出份数或体积预算的删除
    [...pairs].reverse().forEach(([k, v], i) => {
      total += v ? byteSize(v) : 0;
      if (i >= MAX_SNAPS || total > SNAP_BUDGET) dead.push(k);
    });
    if (dead.length) await AsyncStorage.multiRemove(dead);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(data)).catch((e) => console.warn('save failed', e));
      writeSnap(data).catch((e) => console.warn('snapshot failed', e));
    }, 250);
    return () => clearTimeout(timer);
  }, [data, ready, writeSnap]);

  const addTxn = useCallback((input: Omit<Txn, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const txn: Txn = { ...input, id: newId('txn'), createdAt: now, updatedAt: now };
    setData((d) => ({
      ...d,
      txns: [txn, ...d.txns],
      settings: {
        ...d.settings,
        lastCategoryId: txn.categoryId ?? d.settings.lastCategoryId,
        lastAccountId: txn.accountId,
      },
    }));
    return txn;
  }, []);

  const updateTxn = useCallback((id: string, patch: Partial<Txn>) => {
    setData((d) => ({
      ...d,
      txns: d.txns.map((t) =>
        t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t,
      ),
    }));
  }, []);

  const deleteTxn = useCallback((id: string) => {
    const found = ref.current.txns.find((t) => t.id === id);
    setData((d) => ({ ...d, txns: d.txns.filter((t) => t.id !== id) }));
    return found;
  }, []);

  const restoreTxn = useCallback((t: Txn) => {
    setData((d) => (d.txns.some((x) => x.id === t.id) ? d : { ...d, txns: [t, ...d.txns] }));
  }, []);

  const addCategory = useCallback((input: Omit<Category, 'id' | 'sort'>) => {
    setData((d) => {
      const siblings = d.categories.filter(
        (c) => c.type === input.type && (c.parentId ?? '') === (input.parentId ?? ''),
      );
      return {
        ...d,
        categories: [...d.categories, { ...input, id: newId('cat'), sort: siblings.length }],
      };
    });
  }, []);

  const updateCategory = useCallback((id: string, patch: Partial<Category>) => {
    setData((d) => ({
      ...d,
      categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const removeCategory = useCallback((id: string): 'deleted' | 'archived' => {
    const ids = [id, ...ref.current.categories.filter((c) => c.parentId === id).map((c) => c.id)];
    const used = ref.current.txns.some((t) => t.categoryId && ids.includes(t.categoryId));
    if (used) {
      setData((d) => ({
        ...d,
        categories: d.categories.map((c) => (ids.includes(c.id) ? { ...c, archived: true } : c)),
      }));
      return 'archived';
    }
    setData((d) => ({ ...d, categories: d.categories.filter((c) => !ids.includes(c.id)) }));
    return 'deleted';
  }, []);

  const moveCategory = useCallback((id: string, dir: -1 | 1) => {
    setData((d) => {
      const cat = d.categories.find((c) => c.id === id);
      if (!cat) return d;
      const same = d.categories
        .filter((c) => c.type === cat.type && (c.parentId ?? '') === (cat.parentId ?? ''))
        .sort((a, b) => a.sort - b.sort);
      const idx = same.findIndex((c) => c.id === id);
      const swap = same[idx + dir];
      if (!swap) return d;
      return {
        ...d,
        categories: d.categories.map((c) => {
          if (c.id === cat.id) return { ...c, sort: swap.sort };
          if (c.id === swap.id) return { ...c, sort: cat.sort };
          return c;
        }),
      };
    });
  }, []);

  const moveCategoryTo = useCallback((id: string, index: number) => {
    setData((d) => {
      const cat = d.categories.find((c) => c.id === id);
      if (!cat) return d;
      const same = d.categories
        .filter((c) => c.type === cat.type && (c.parentId ?? '') === (cat.parentId ?? ''))
        .sort((a, b) => a.sort - b.sort);
      const from = same.findIndex((c) => c.id === id);
      if (from < 0) return d;
      // index 是「同级里去掉被拖项后」的插入位置
      const others = same.filter((c) => c.id !== id);
      const to = Math.max(0, Math.min(index, others.length));
      if (to === from) return d;
      others.splice(to, 0, cat);
      const sortById = new Map(others.map((c, i) => [c.id, i]));
      return {
        ...d,
        categories: d.categories.map((c) =>
          sortById.has(c.id) ? { ...c, sort: sortById.get(c.id) as number } : c,
        ),
      };
    });
  }, []);

  const addAccount = useCallback((input: Omit<Account, 'id' | 'sort'>) => {
    setData((d) => ({
      ...d,
      accounts: [...d.accounts, { ...input, id: newId('acc'), sort: d.accounts.length }],
    }));
  }, []);

  const updateAccount = useCallback((id: string, patch: Partial<Account>) => {
    setData((d) => ({
      ...d,
      accounts: d.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }, []);

  const removeAccount = useCallback((id: string): 'deleted' | 'archived' => {
    const used = ref.current.txns.some((t) => t.accountId === id || t.toAccountId === id);
    if (used) {
      // 有历史记录的账户不能直接删：改成归档，历史仍然可查
      setData((d) => ({
        ...d,
        accounts: d.accounts.map((a) =>
          a.id === id ? { ...a, archived: true, hidden: false } : a,
        ),
      }));
      return 'archived';
    }
    setData((d) => ({ ...d, accounts: d.accounts.filter((a) => a.id !== id) }));
    return 'deleted';
  }, []);

  /** 账户拖拽排序：只在当前显示的有效账户里调整顺序，隐藏 / 归档账户不受影响 */
  const moveAccountTo = useCallback((id: string, index: number) => {
    setData((d) => {
      const acc = d.accounts.find((a) => a.id === id);
      if (!acc || acc.hidden || acc.archived) return d;
      const active = d.accounts
        .filter((a) => !a.hidden && !a.archived)
        .sort((a, b) => a.sort - b.sort);
      const from = active.findIndex((a) => a.id === id);
      if (from < 0) return d;
      // index 是「有效账户里去掉被拖项后」的插入位置
      const others = active.filter((a) => a.id !== id);
      const to = Math.max(0, Math.min(index, others.length));
      if (to === from) return d;
      others.splice(to, 0, acc);
      // 隐藏 / 归档账户排在有效账户之后，并统一重排 sort 避免出现重复值
      const rest = d.accounts
        .filter((a) => a.hidden || a.archived)
        .sort((a, b) => a.sort - b.sort);
      const all = [...others, ...rest];
      const sortById = new Map(all.map((a, i) => [a.id, i]));
      return {
        ...d,
        accounts: d.accounts.map((a) => ({
          ...a,
          sort: sortById.get(a.id) ?? a.sort,
        })),
      };
    });
  }, []);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  }, []);

  const replaceData = useCallback((d: AppData) => setData(migrate(d)), []);

  /** 批量写入导入的账单：先补全对不上名字的账户/分类，再记一条可撤销的导入批次 */
  const importTxns = useCallback(
    (input: {
      txns: DraftTxn[];
      source: string;
      fileName?: string;
      skipped: number;
    }) => {
      const now = new Date().toISOString();
      const importId = newId('imp');
      // 账单里出现、本地没有的账户和分类，在这里按名字创建
      const plan = planEntities(ref.current, input.txns);
      const created: Txn[] = [];
      let dropped = 0;
      input.txns.forEach((t, i) => {
        const { accountId, categoryId, toAccountId } = plan.resolved[i];
        if (!accountId) {
          dropped += 1;
          return;
        }
        if (t.type === 'transfer' && !toAccountId) {
          dropped += 1;
          return;
        }
        created.push({
          id: newId('txn'),
          type: t.type,
          amount: t.amount,
          occurredAt: t.occurredAt,
          categoryId,
          accountId,
          toAccountId,
          note: t.note,
          sourceId: t.sourceId,
          createdAt: now,
          updatedAt: now,
          importId,
        });
      });
      const batch: ImportBatch = {
        id: importId,
        at: now,
        source: input.source,
        fileName: input.fileName,
        count: created.length,
        skipped: input.skipped + dropped,
        txnIds: created.map((t) => t.id),
        newCategories: plan.categories.length,
        newAccounts: plan.accounts.length,
        createdCategoryIds: plan.categories.map((c) => c.id),
        createdAccountIds: plan.accounts.map((a) => a.id),
      };
      const revivedIds = new Set(plan.revived.map((c) => c.id));
      setData((d) => ({
        ...d,
        categories: [
          ...d.categories.map((c) => (revivedIds.has(c.id) ? { ...c, archived: false } : c)),
          ...plan.categories,
        ],
        accounts: [...d.accounts, ...plan.accounts],
        txns: [...created, ...d.txns],
        imports: [batch, ...d.imports].slice(0, 50),
      }));
      return {
        id: importId,
        count: created.length,
        newCategories: plan.categories.length,
        newAccounts: plan.accounts.length,
      };
    },
    [],
  );

  /** 撤销一次导入：删掉这批账单，并清理因此新建、现在没人用的账户/分类 */
  const undoImport = useCallback((id: string) => {
    const removed = ref.current.txns.filter((t) => t.importId === id).length;
    setData((d) => {
      const batch = d.imports.find((b) => b.id === id);
      const keep = d.txns.filter((t) => t.importId !== id);
      const imports = d.imports.filter((b) => b.id !== id);
      if (!batch) return { ...d, txns: keep, imports };
      const usedCats = new Set(keep.map((t) => t.categoryId).filter(Boolean) as string[]);
      const usedAccs = new Set<string>();
      for (const t of keep) {
        usedAccs.add(t.accountId);
        if (t.toAccountId) usedAccs.add(t.toAccountId);
      }
      const createdCats = new Set(batch.createdCategoryIds ?? []);
      const createdAccs = new Set(batch.createdAccountIds ?? []);
      const categories = d.categories.filter((c) => {
        if (!createdCats.has(c.id)) return true;
        if (usedCats.has(c.id)) return true;
        // 还有保留下来的账单挂在它的子分类上，就保留这个父分类
        return d.categories.some((x) => x.parentId === c.id && usedCats.has(x.id));
      });
      const accounts = d.accounts.filter((a) => !createdAccs.has(a.id) || usedAccs.has(a.id));
      return { ...d, txns: keep, categories, accounts, imports };
    });
    return removed;
  }, []);

  const listSnapshots = useCallback(async () => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(SNAP));
    const pairs = await AsyncStorage.multiGet(keys);
    return pairs
      .map(([key, value]) => {
        let txns = 0;
        if (value) {
          try {
            const parsed = JSON.parse(value);
            txns = Array.isArray(parsed.txns) ? parsed.txns.length : 0;
          } catch {
            txns = 0;
          }
        }
        return {
          key,
          day: key.slice(SNAP.length),
          bytes: value ? byteSize(value) : 0,
          txns,
        };
      })
      .sort((a, b) => (a.day < b.day ? 1 : -1));
  }, []);

  const restoreSnapshot = useCallback(async (key: string) => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) throw new Error('快照不存在');
    setData(migrate(JSON.parse(raw)));
  }, []);

  const deleteSnapshot = useCallback(async (key: string) => {
    await AsyncStorage.removeItem(key);
    // 删掉当天的快照后，下一次改动仍允许重新生成
    snapDayRef.current = '';
  }, []);

  const backupNow = useCallback(async () => {
    await AsyncStorage.removeItem(`${SNAP}${ymd(new Date())}`);
    snapDayRef.current = '';
    // 手动备份不受间隔限制，也不去重
    await writeSnap(ref.current, { force: true });
  }, [writeSnap]);

  const value = useMemo<StoreValue>(
    () => ({
      data,
      ready,
      addTxn,
      updateTxn,
      deleteTxn,
      restoreTxn,
      addCategory,
      updateCategory,
      removeCategory,
      moveCategory,
      moveCategoryTo,
      addAccount,
      updateAccount,
      removeAccount,
      moveAccountTo,
      setSettings,
      replaceData,
      importTxns,
      undoImport,
      listSnapshots,
      restoreSnapshot,
      deleteSnapshot,
      backupNow,
    }),
    [
      data,
      ready,
      addTxn,
      updateTxn,
      deleteTxn,
      restoreTxn,
      addCategory,
      updateCategory,
      removeCategory,
      moveCategory,
      moveCategoryTo,
      addAccount,
      updateAccount,
      removeAccount,
      moveAccountTo,
      setSettings,
      replaceData,
      importTxns,
      undoImport,
      listSnapshots,
      restoreSnapshot,
      deleteSnapshot,
      backupNow,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
