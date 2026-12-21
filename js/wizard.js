/**
 * 等等鴨 V4｜新手投資配置問卷引擎
 * 完整涵蓋 4 階段：
 *  1) 7 題情境診斷 → 透明公式推導【股／債／現金安全墊】比例 + 互動微調與壓力回撤預估
 *  2) 真實台股 1,080 檔資料庫連動 →【核心 ETF ＋ 防禦債券 ETF ＋ 衛星精選個股】智能選股與自訂替換
 *  3) 科學化【倉位配置與風控檢核】→ 波動度反比調整、單檔/單產業上限、張數/零股換算、大跌壓力測試
 *  4) 【批次入場執行計畫】→ 價格觸發＋時間保底雙軌分批、逐批股數明細、一鍵加入自選/建立到價提醒/匯入模擬倉/匯出
 */
import { renderDonutSvg } from './charts.js';

export const DEFAULT_ANSWERS = {
  horizon: 'long',         // short | mid | long | income
  stage: 'growth',         // starter | growth | family | pre_retire
  emergencyFund: 'yes',    // yes | partial | no
  maxDD: 20,               // 8 | 15 | 20 | 30
  capital: 300000,         // TWD
  monthlyDca: 15000,       // TWD/month
  orderUnit: 'odd',        // odd (零股精準) | lot (整張優先)
  style: 'core_sat',       // passive | core_sat | quant_sat
  pickPref: 'balanced',    // bluechip | dividend | growth | balanced
  avoidHighDebt: true,
  avoidHighPe: true,
  entryMode: 'auto_env',   // auto_env | equal_dca | pyramid_dip
};

const fmtInt = n => Number.isFinite(n) ? Math.round(n).toLocaleString('zh-TW') : '—';
const fmtNum = (n, d = 1) => Number.isFinite(n) ? n.toLocaleString('zh-TW', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * 純函式：根據問卷答案、真實市場目錄與手動覆寫，計算完整四階段配置藍圖
 */
export function computeWizardPlan(ans, catalog, overrides = {}) {
  const env = catalog?.environment || { score: 60, label: '偏多', sentiment: 60, sentimentLabel: '中性' };
  const etfs = catalog?.etfs || [];
  const stocks = catalog?.stocks || [];
  const capital = Math.max(10000, Number(ans.capital) || 300000);

  /* ---------- Stage 1: 股 / 債 / 現金比例推導 ---------- */
  let equityBase = 60;
  const reasons = [];

  const horizonDelta = { short: -25, mid: 0, long: 15, income: -10 }[ans.horizon] ?? 0;
  equityBase += horizonDelta;
  reasons.push(`投資年限（${{ short: '1–3 年短期', mid: '3–7 年中期', long: '7 年以上長期', income: '現金流領息' }[ans.horizon]}）：股票基準 ${horizonDelta >= 0 ? '+' : ''}${horizonDelta}%`);

  const stageDelta = { starter: 10, growth: 5, family: -5, pre_retire: -15 }[ans.stage] ?? 0;
  equityBase += stageDelta;
  reasons.push(`人生階段（${{ starter: '剛起步／學生', growth: '職場成長期', family: '家庭責任期', pre_retire: '準退休／穩健期' }[ans.stage]}）：${stageDelta >= 0 ? '+' : ''}${stageDelta}%`);

  const ddCap = { 8: 25, 15: 42, 20: 58, 30: 85 }[Number(ans.maxDD)] ?? 58;
  if (equityBase > ddCap) {
    reasons.push(`回撤承受度上限（最大容忍 -${ans.maxDD}%）：股票比例由 ${equityBase}% 壓降至 ${ddCap}% 以守住心理防線`);
    equityBase = ddCap;
  } else {
    reasons.push(`回撤承受度（容忍 -${ans.maxDD}%）：符合目前風險預算`);
  }

  let cashPct = ans.emergencyFund === 'no' ? 20 : ans.emergencyFund === 'partial' ? 12 : 6;
  if (ans.emergencyFund !== 'yes') {
    reasons.push(`緊急預備金尚未備足 6 個月：先保留 ${cashPct}% 作為高流動現金／極短債安全墊`);
  }
  // 大盤環境動態微調
  if (env.sentiment >= 75) {
    equityBase = Math.max(20, equityBase - 5);
    cashPct = Math.min(30, cashPct + 5);
    reasons.push(`目前市場情緒偏熱（${env.sentiment} 分）：暫減 5% 股票並增留 5% 現金供分批承接`);
  } else if (env.sentiment <= 35) {
    reasons.push(`目前市場情緒偏冷（${env.sentiment} 分）：維持目標股債比，適合紀律分批布局`);
  }

  let eqPct = Number.isFinite(overrides.eqPct) ? Math.max(10, Math.min(95, overrides.eqPct)) : Math.max(20, Math.min(90, equityBase));
  let cashFinal = Number.isFinite(overrides.cashPct) ? Math.max(0, Math.min(40, overrides.cashPct)) : cashPct;
  if (eqPct + cashFinal > 100) cashFinal = Math.max(0, 100 - eqPct);
  const bondPct = Math.max(0, 100 - eqPct - cashFinal);

  const riskLabel = eqPct >= 75 ? '積極成長型' : eqPct >= 55 ? '平衡成長型' : eqPct >= 38 ? '穩健防禦型' : '保守護本型';

  /* ---------- Stage 2: 核心 ETF + 防禦債券 + 衛星個股選股 ---------- */
  const byCode = new Map([...etfs, ...stocks].map(x => [x.code, x]));
  const pickEtf = code => byCode.get(code);

  // Core equity ETFs
  const coreEquityList = [];
  if (ans.horizon === 'income' || ans.pickPref === 'dividend') {
    [pickEtf('006208'), pickEtf('00713'), pickEtf('00878')].forEach(x => x && coreEquityList.push({ ...x, bucket: 'equity_core', why: x.code === '006208' ? '低費率大盤市值核心，兼顧長期成長' : x.code === '00713' ? '高息低波選股，空頭抗跌能力突出' : '季配永續高股息，提供穩定現金流' }));
  } else if (ans.pickPref === 'bluechip') {
    [pickEtf('0050'), pickEtf('00850')].forEach(x => x && coreEquityList.push({ ...x, bucket: 'equity_core', why: x.code === '0050' ? '台灣前 50 大市值龍頭核心' : '單一持股 30% 上限，平衡台積電集中度' }));
  } else {
    [pickEtf('006208'), pickEtf('00713')].forEach(x => x && coreEquityList.push({ ...x, bucket: 'equity_core', why: x.code === '006208' ? '低內扣台灣 50 指數核心，新手首選' : '搭配低波動高息因子，降低整體震盪' }));
  }

  // Defense bond ETFs
  const bondList = [];
  if (bondPct > 0) {
    if (ans.maxDD <= 15 || ans.horizon === 'short') {
      [pickEtf('00864B'), pickEtf('00719B'), pickEtf('00720B')].forEach(x => x && bondList.push({ ...x, bucket: 'bond', why: x.code === '00864B' ? '極短天期美國公債，波動極低近似定存' : x.code === '00719B' ? '1–3 年短債，息收與保本兼顧' : '投資等級企業債，提升債息收益' }));
    } else {
      [pickEtf('00720B'), pickEtf('00679B')].forEach(x => x && bondList.push({ ...x, bucket: 'bond', why: x.code === '00720B' ? '投資級公司債提供約 5.6% 息收緩衝' : '20 年美債在股市系統性大跌時具避險保護' }));
    }
  }

  // Satellite individual stocks (from REAL TWSE catalog!)
  const satShareOfEquity = ans.style === 'passive' ? 0 : ans.style === 'core_sat' ? 0.32 : 0.48;
  let satCandidates = stocks.filter(s => {
    if (ans.avoidHighDebt && s.industry !== '金融保險業' && s.debtRatio != null && s.debtRatio > 70) return false;
    if (ans.avoidHighPe && s.pe != null && s.pe > 42) return false;
    return s.close > 0;
  });

  const scoreForPref = s => {
    let sc = s.fundScore || 50;
    if (ans.pickPref === 'bluechip') sc += (s.size === '大型股' ? 22 : 0) + (s.margin > 20 ? 10 : 0);
    else if (ans.pickPref === 'dividend') sc += ((s.yield || 0) * 6) + (s.pe && s.pe < 16 ? 12 : 0);
    else if (ans.pickPref === 'growth') sc += Math.min(35, (s.growth || 0) * 0.5) + (s.hasSignal ? 18 : 0);
    else sc += (s.size === '大型股' ? 12 : 0) + (s.hasSignal ? 14 : 0) + ((s.yield || 0) * 2.5);
    if (ans.style === 'quant_sat' && s.hasSignal) sc += 18;
    return sc;
  };
  satCandidates = satCandidates.map(s => ({ ...s, _rank: scoreForPref(s) })).sort((a, b) => b._rank - a._rank);

  // Pick 3–4 diversified satellite stocks (max 2 per industry)
  const satList = [];
  const secUsed = {};
  if (satShareOfEquity > 0) {
    const desiredSat = ans.style === 'quant_sat' ? 4 : 3;
    for (const s of satCandidates) {
      if (satList.length >= desiredSat) break;
      if ((secUsed[s.industry] || 0) >= 2) continue;
      secUsed[s.industry] = (secUsed[s.industry] || 0) + 1;
      const tags = [];
      if (s.hasSignal) tags.push(`量化訊號 ${s.signalScore} 分`);
      if (s.growth != null && s.growth > 15) tags.push(`營收年增 +${s.growth.toFixed(0)}%`);
      if (s.margin != null && s.margin > 15) tags.push(`營益率 ${s.margin.toFixed(1)}%`);
      if (s.yield != null && s.yield >= 4) tags.push(`估殖利率 ${s.yield.toFixed(1)}%`);
      satList.push({ ...s, bucket: 'equity_sat', why: tags.join(' · ') || `基本面評級「${s.fundGrade}」` });
    }
  }

  // Apply user custom selection overrides (exclude / add)
  const excluded = new Set(overrides.excluded || []);
  const customAdded = (overrides.added || []).map(c => byCode.get(c)).filter(Boolean);

  let selectedCore = coreEquityList.filter(x => !excluded.has(x.code));
  if (!selectedCore.length && coreEquityList.length) selectedCore = [coreEquityList[0]];
  let selectedBonds = bondList.filter(x => !excluded.has(x.code));
  let selectedSats = satList.filter(x => !excluded.has(x.code));
  for (const extra of customAdded) {
    if (excluded.has(extra.code)) continue;
    const exists = [...selectedCore, ...selectedBonds, ...selectedSats].some(x => x.code === extra.code);
    if (exists) continue;
    if (extra.industry === '債券型ETF') selectedBonds.push({ ...extra, bucket: 'bond', why: '使用者自選加入之防禦債券標的' });
    else if (extra.size === 'ETF') selectedCore.push({ ...extra, bucket: 'equity_core', why: '使用者自選加入之核心 ETF' });
    else selectedSats.push({ ...extra, bucket: 'equity_sat', why: `使用者自選衛星個股（基本面${extra.fundGrade || '中'}）` });
  }

  /* ---------- Stage 3: 科學化倉位配置（波動度反比 + 集中度上限） ---------- */
  const holdings = [];
  const actualSatShare = selectedSats.length ? satShareOfEquity : 0;
  const eqCorePctTotal = eqPct * (1 - actualSatShare);
  const eqSatPctTotal = eqPct * actualSatShare;

  const allocateBucket = (list, bucketPct, capSinglePct) => {
    if (!list.length || bucketPct <= 0) return;
    // Inverse volatility weighting: calmer assets get slightly higher weight
    const invVols = list.map(x => {
      const vol = x.volAnnual || (x.atrPct ? x.atrPct * Math.sqrt(252) * 0.65 : 26);
      return 1 / Math.max(5, vol);
    });
    const sumInv = invVols.reduce((a, b) => a + b, 0) || 1;
    let weights = invVols.map(iv => (iv / sumInv) * bucketPct);
    // Enforce single-position cap and redistribute surplus
    for (let iter = 0; iter < 3; iter++) {
      let excess = 0;
      const freeIdx = [];
      weights = weights.map((w, i) => {
        if (w > capSinglePct) { excess += w - capSinglePct; return capSinglePct; }
        freeIdx.push(i); return w;
      });
      if (excess > 0.01 && freeIdx.length) {
        const add = excess / freeIdx.length;
        freeIdx.forEach(i => { weights[i] += add; });
      }
    }
    // Round at the cumulative dollar boundary; never scale up capped weights.
    let allocated = 0, weightSoFar = 0;
    list.forEach((item, i) => {
      const wPct = Math.round(weights[i] * 10) / 10;
      weightSoFar += weights[i];
      const next = Math.round(capital * Math.min(bucketPct, weightSoFar) / 100);
      const amount = next - allocated;
      allocated = next;
      const price = item.close || 50;
      const rawShares = Math.floor(amount / price);
      const shares = ans.orderUnit === 'lot' && rawShares >= 1000 ? Math.floor(rawShares / 1000) * 1000 : Math.max(1, rawShares);
      const actualCost = Math.round(shares * price);
      const estFee = Math.max(1, Math.round(actualCost * 0.001425 * 0.6));
      const isSat = item.bucket === 'equity_sat';
      const stopLoss = isSat ? (item.stopLoss || Math.round(price * 0.91 * 100) / 100) : null;
      const stopRiskAmt = stopLoss ? Math.round((price - stopLoss) * shares) : 0;
      const stopRiskPct = stopLoss ? Math.round((stopRiskAmt / capital) * 1000) / 10 : 0;
      const estVol = item.volAnnual || (item.atrPct ? Math.round(item.atrPct * Math.sqrt(252) * 0.6 * 10) / 10 : 26);
      holdings.push({
        code: item.code,
        name: item.name,
        bucket: item.bucket,
        bucketLabel: item.bucket === 'equity_core' ? '核心股票 ETF' : item.bucket === 'bond' ? '防禦債券 ETF' : '衛星精選個股',
        industry: item.industry,
        price,
        weightPct: wPct,
        targetAmount: amount,
        shares,
        lots: Math.floor(shares / 1000),
        oddShares: shares % 1000,
        actualCost,
        estFee,
        yield: item.yield ?? 0,
        divFreq: item.divFreq || (isSat ? '年配' : '季配'),
        volAnnual: estVol,
        stopLoss,
        stopRiskAmt,
        stopRiskPct,
        why: item.why,
        hasSignal: !!item.hasSignal,
      });
    });
  };

  allocateBucket(selectedCore, eqCorePctTotal, 45);
  allocateBucket(selectedSats, eqSatPctTotal, 15);
  allocateBucket(selectedBonds, bondPct, 40);

  // Portfolio-level expected volatility, dividend yield & stress tests
  const eqVol = 19.5, bondVol = 7.5;
  const portVol = Math.round(Math.sqrt(((eqPct / 100) * eqVol) ** 2 + ((bondPct / 100) * bondVol) ** 2 + 2 * (eqPct / 100) * (bondPct / 100) * eqVol * bondVol * (-0.12)) * 10) / 10;
  const estBearDD = Math.round((eqPct * 0.34 + bondPct * 0.06) * 10) / 10;
  const stressCrash15 = Math.round(capital * (-0.15 * (eqPct / 100) + 0.025 * (bondPct / 100)));
  const stressDualKill = Math.round(capital * (-0.18 * (eqPct / 100) - 0.06 * (bondPct / 100)));
  const maxSingle = holdings.reduce((a, b) => (!a || b.targetAmount > a.targetAmount ? b : a), null);
  const stressSingle20 = maxSingle ? Math.round(-maxSingle.targetAmount * 0.20) : 0;
  const wYield = holdings.reduce((s, h) => s + (h.weightPct / 100) * (h.yield || 2.5), 0) + (cashFinal / 100) * 1.6;
  const totalSatStopRisk = holdings.reduce((s, h) => s + (h.stopRiskAmt || 0), 0);

  // Industry concentration
  const secConc = {};
  for (const h of holdings) {
    secConc[h.industry] = (secConc[h.industry] || 0) + h.weightPct;
  }
  const industryBreakdown = Object.entries(secConc).map(([k, v]) => ({ industry: k, weightPct: Math.round(v * 10) / 10 })).sort((a, b) => b.weightPct - a.weightPct);

  /* ---------- Stage 4: 批次入場計畫（價格觸發 + 時間保底雙軌） ---------- */
  const mode = ans.entryMode === 'auto_env'
    ? (env.sentiment >= 72 ? 'pyramid_4' : env.sentiment <= 40 ? 'equal_3' : 'pyramid_3')
    : ans.entryMode;

  const trancheSpecs = {
    equal_dca: [
      { no: 1, pct: 25, trigger: '第 1 週即期建立底倉（不猜最低點）', dipPct: 0, fallbackDays: 0, note: '先參與市場、克服觀望焦慮' },
      { no: 2, pct: 25, trigger: '滿 3 週固定投入（或單檔拉回 -4% 提前進場）', dipPct: -4, fallbackDays: 21, note: '紀律平均成本' },
      { no: 3, pct: 25, trigger: '滿 6 週固定投入（或單檔拉回 -7% 提前進場）', dipPct: -7, fallbackDays: 42, note: '檢視持股波動是否符合預期' },
      { no: 4, pct: 25, trigger: '滿 9 週完成首批建倉（或拉回 -10% 加速）', dipPct: -10, fallbackDays: 63, note: '建倉完成後轉入每月定期定額與再平衡' },
    ],
    equal_3: [
      { no: 1, pct: 40, trigger: '市場情緒偏冷，即期建立 40% 核心底倉', dipPct: 0, fallbackDays: 0, note: '低檔區拉高首批比重' },
      { no: 2, pct: 30, trigger: '滿 2 週（或拉回 -5% 提前承接）', dipPct: -5, fallbackDays: 14, note: '逢低擴大股數累積' },
      { no: 3, pct: 30, trigger: '滿 4 週（或拉回 -9% 提前承接）', dipPct: -9, fallbackDays: 28, note: '完成目標部位配置' },
    ],
    pyramid_3: [
      { no: 1, pct: 30, trigger: '即期開倉 30%（先買核心 ETF 與防禦債）', dipPct: 0, fallbackDays: 0, note: '小部位進場熟悉波動，不追當日漲幅 > 4% 個股' },
      { no: 2, pct: 30, trigger: '標的回檔 -5% 或大盤回測 20MA（時間保底：第 30 天）', dipPct: -5, fallbackDays: 30, note: '拉回加碼壓低均價；若一路上漲滿 30 天依紀律補倉避免踏空' },
      { no: 3, pct: 40, trigger: '標的回檔 -10% 或大盤情緒降至 45 以下（時間保底：第 60 天）', dipPct: -10, fallbackDays: 60, note: '保留最大彈藥在相對便宜區間投入' },
    ],
    pyramid_dip: [
      { no: 1, pct: 25, trigger: '即期建立 25% 觀察底倉', dipPct: 0, fallbackDays: 0, note: '有部位才會真正關心市場節奏' },
      { no: 2, pct: 30, trigger: '標的回檔 -5% 觸發加碼（時間保底：第 28 天）', dipPct: -5, fallbackDays: 28, note: '系統可一鍵為每檔設定 -5% 到價提醒' },
      { no: 3, pct: 45, trigger: '標的回檔 -10% 觸發重倉（時間保底：第 60 天）', dipPct: -10, fallbackDays: 60, note: '大幅拉回時拉低整體持有成本' },
    ],
    pyramid_4: [
      { no: 1, pct: 20, trigger: `大盤情緒偏熱（${env.sentiment} 分），首批保守投入 20%`, dipPct: 0, fallbackDays: 0, note: '高檔區縮小首批資金，避免剛買就遇回檔重傷信心' },
      { no: 2, pct: 25, trigger: '標的回檔 -4% 或站穩支撐（時間保底：第 21 天）', dipPct: -4, fallbackDays: 21, note: '逢震盪承接核心部位' },
      { no: 3, pct: 25, trigger: '標的回檔 -8%（時間保底：第 45 天）', dipPct: -8, fallbackDays: 45, note: '中段回檔攤平成本' },
      { no: 4, pct: 30, trigger: '標的回檔 -12% 或情緒回歸中性（時間保底：第 75 天）', dipPct: -12, fallbackDays: 75, note: '保留最多現金等待系統性修正' },
    ],
  }[mode] || [];

  const investableAmt = Math.round(capital * ((eqPct + bondPct) / 100));
  const today = new Date('2026-12-19T00:00:00Z');
  let cumDeployed = 0;
  const tranches = trancheSpecs.map(t => {
    const dt = new Date(today.getTime() + t.fallbackDays * 86400000);
    const fallbackDate = dt.toISOString().slice(0, 10);
    const amt = Math.round(investableAmt * (t.pct / 100));
    cumDeployed += amt;
    const orders = holdings.map(h => {
      const targetPx = Math.round(h.price * (1 + t.dipPct / 100) * 100) / 100;
      const sliceAmt = Math.round(h.targetAmount * (t.pct / 100));
      const qty = Math.max(1, Math.floor(sliceAmt / Math.max(targetPx, 0.1)));
      return { code: h.code, name: h.name, bucketLabel: h.bucketLabel, targetPx, sliceAmt, qty };
    });
    return { ...t, fallbackDate, amount: amt, remainingCash: Math.max(0, capital - cumDeployed), orders };
  });

  return {
    answers: { ...ans, capital },
    env,
    allocation: {
      equityPct: eqPct,
      bondPct,
      cashPct: cashFinal,
      equityAmt: Math.round(capital * eqPct / 100),
      bondAmt: Math.round(capital * bondPct / 100),
      cashAmt: Math.round(capital * cashFinal / 100),
      riskLabel,
      reasons,
      portVol,
      estBearDD,
      ddExceedsTolerance: estBearDD > Number(ans.maxDD) + 2,
      expectedYieldPct: Math.round(wYield * 100) / 100,
      expectedAnnualDiv: Math.round(capital * (wYield / 100)),
    },
    holdings,
    candidatesAlt: satCandidates.filter(s => !holdings.some(h => h.code === s.code)).slice(0, 16),
    stress: {
      crash15: stressCrash15,
      crash15Pct: Math.round(stressCrash15 / capital * 1000) / 10,
      dualKill: stressDualKill,
      dualKillPct: Math.round(stressDualKill / capital * 1000) / 10,
      single20: stressSingle20,
      maxSingleName: maxSingle ? `${maxSingle.name} (${maxSingle.code})` : '—',
      totalSatStopRisk,
      totalSatStopRiskPct: Math.round(totalSatStopRisk / capital * 1000) / 10,
    },
    industryBreakdown,
    tranches,
    rebalanceRule: `當股票或債券實際比重偏離目標（股 ${eqPct}%／債 ${bondPct}%）超過 ±5% 時，優先用每月加碼 NT$ ${fmtInt(ans.monthlyDca)} 買進低估一側，減少賣出稅費；每年年底檢查一次再平衡。`,
  };
}

/* ===================== 互動畫面渲染 ===================== */

export function wizardPicks(holdings = []) {
  return holdings.map(h => ({ code: h.code, name: h.name, amount: h.targetAmount, yield: h.yield, divFreq: h.divFreq }));
}

export function renderWizardView(root, ctx) {
  const savedAns = ctx.loadLS('wd4-wizard-ans', DEFAULT_ANSWERS);
  const ans = { ...DEFAULT_ANSWERS, ...savedAns };
  const overrides = ctx.loadLS('wd4-wizard-ovr', { eqPct: null, cashPct: null, excluded: [], added: [] });
  let step = ctx.state.wizardStep ?? 0; // 0: 問卷診斷, 1: 股債比, 2: 智能選股, 3: 倉位與批次入場

  const save = () => {
    ctx.saveLS('wd4-wizard-ans', ans);
    ctx.saveLS('wd4-wizard-ovr', overrides);
    ctx.state.wizardStep = step;
  };

  function draw() {
    save();
    const plan = computeWizardPlan(ans, ctx.cache.wizardCatalog, overrides);
    ctx.saveLS('wd4-wizard-last-plan', {
      at: new Date().toISOString(),
      picks: wizardPicks(plan.holdings),
    });
    const { allocation: al, holdings, stress, tranches, env } = plan;

    const stepsMeta = [
      ['01', '7 題風險與目標診斷'],
      ['02', '股債比與現金安全墊'],
      ['03', '選股與標的篩選'],
      ['04', '倉位配置與批次入場'],
    ];

    root.innerHTML = `
      <div class="wiz-hero">
        <div>
          <div class="eyebrow">BEGINNER PORTFOLIO ARCHITECT · 問卷式投資配置</div>
          <h2 style="margin:6px 0 8px;font-size:26px">不知道怎麼買第一筆？讓等等鴨一步步幫你配好。</h2>
          <p style="margin:0;font-size:13.5px;color:var(--ink-2);line-height:1.8">
            透過 7 個白話情境問題，串接目前台股基本面快照與大盤環境（環境分 <b>${env.score} · ${env.label}</b>），透明推導你的 <b>股債現金比 → 核心與衛星選股 → 波動度倉位與停損壓力測試 → 價格＋時間雙軌分批入場表</b>。
          </p>
        </div>
        <img src="assets/duck-portrait.svg" alt="抱著研究筆記本的等等鴨">
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0 16px">
        <button class="btn teal sm" id="student-example">套用影片範例</button>
        <span class="card-sub">學生 · 30 萬元 · 預備金 3 個月 · 可接受下跌 15% · 分 4 批</span>
        <button class="btn sm" id="undo-example" ${ctx.state.beforeExample?'':'hidden'}>還原先前問卷</button>
        <button class="btn sm" id="see-dividends">前往配息月曆 →</button>
      </div>
      <div class="wiz-stepper">
        ${stepsMeta.map(([num, title], idx) => `
          <button class="wiz-step-pill ${step === idx ? 'on' : step > idx ? 'done' : ''}" data-wstep="${idx}">
            <span class="num">${step > idx ? '✓' : num}</span>
            <div>
              <div style="font-size:11px;color:var(--muted)">階段 ${idx + 1}</div>
              <b style="font-size:13px">${title}</b>
            </div>
          </button>
        `).join('')}
      </div>

      <div id="wiz-stage"></div>
    `;

    root.querySelectorAll('[data-wstep]').forEach(b => b.onclick = () => { step = Number(b.dataset.wstep); draw(); });

    root.querySelector('#student-example').onclick=()=>{
      if(!ctx.state.beforeExample)ctx.state.beforeExample=structuredClone({ans,overrides,step});
      Object.assign(ans,DEFAULT_ANSWERS,{stage:'starter',maxDD:15,emergencyFund:'partial',entryMode:'equal_dca'});
      Object.assign(overrides,{eqPct:null,cashPct:null,excluded:[],added:[]});
      step=1;draw();ctx.toast('已試算學生範例。前往配息月曆後，按「匯入問卷藍圖」查看每月金額。');
    };
    root.querySelector('#undo-example').onclick=()=>{
      const saved=ctx.state.beforeExample;if(!saved)return;
      Object.assign(ans,saved.ans);Object.assign(overrides,saved.overrides);step=saved.step;
      ctx.state.beforeExample=null;draw();ctx.toast('已還原原來的問卷設定');
    };
    root.querySelector('#see-dividends').onclick=()=>ctx.navigate('planner','div');
    const stage = root.querySelector('#wiz-stage');
    if (step === 0) renderStepQuestions(stage, ans, overrides, plan, () => { step = 1; draw(); }, draw);
    else if (step === 1) renderStepAssetMix(stage, ans, overrides, plan, () => { step = 0; draw(); }, () => { step = 2; draw(); }, draw);
    else if (step === 2) renderStepSelection(stage, ans, overrides, plan, ctx, () => { step = 1; draw(); }, () => { step = 3; draw(); }, draw);
    else renderStepSizingAndTranches(stage, ans, overrides, plan, ctx, () => { step = 2; draw(); }, draw);
  }

  draw();
}

function renderStepQuestions(el, ans, overrides, plan, onNext, redraw) {
  const cap = Number(ans.capital) || 300000;
  const optCards = (field, options) => `<div class="q-options">${options.map(o => `
    <button type="button" class="q-opt ${ans[field] === o.v ? 'selected' : ''}" data-qf="${field}" data-qv="${o.v}">
      <strong>${o.t}</strong>
      <small>${o.d}</small>
    </button>`).join('')}</div>`;

  el.innerHTML = `
    <div class="q-card">
      <div class="eyebrow">Q1 / 7 · 投資目標與時間跨度</div>
      <h3 style="margin:6px 0 4px">這筆資金預計可以放在市場多久不動用？</h3>
      ${optCards('horizon', [
        { v: 'short', t: '短期（1–3 年）', d: '近期可能買房、進修或備用，不能承受大幅帳面虧損。' },
        { v: 'mid', t: '中期（3–7 年）', d: '累積第一桶金或資產增值，能接受一次景氣循環震盪。' },
        { v: 'long', t: '長期（7 年以上複利）', d: '退休或長期財富累積，時間能撫平短期波動。' },
        { v: 'income', t: '穩健領息現金流', d: '偏好季配／月配股債息收，希望帳面波動溫和。' },
      ])}
      <div class="why-box">🦆 <b>為什麼問這題？</b>時間越長，承受股票短期下跌並等它漲回來的空間越大；3 年內要用的錢絕不該重壓高波動個股。</div>
    </div>

    <div class="q-card">
      <div class="eyebrow">Q2 / 7 · 人生階段與安全緩衝</div>
      <h3 style="margin:6px 0 4px">你目前的收入階段，以及是否已留好 6 個月生活緊急預備金？</h3>
      ${optCards('stage', [
        { v: 'starter', t: '剛出社會／學生', d: '本金尚小但人力資本長，重紀律養成與定期定額。' },
        { v: 'growth', t: '職場成長期', d: '收入穩定成長，可承擔適度波動追求資產複利。' },
        { v: 'family', t: '家庭責任期', d: '有房貸或育兒支出，須兼顧成長與下檔保護。' },
        { v: 'pre_retire', t: '準退休／資產守護', d: '重視資產保值與低回撤現金流。' },
      ])}
      <div style="margin-top:12px">
        <div class="card-sub" style="margin-bottom:6px">是否已另外預留 6 個月緊急預備金（不計入投資本金）？</div>
        <div class="tabs">
          ${[['yes', '已備足 6 個月以上'], ['partial', '大約 3 個月'], ['no', '還沒有（請先保留安全現金）']].map(([v, l]) =>
            `<button type="button" class="${ans.emergencyFund === v ? 'on' : ''}" data-qf="emergencyFund" data-qv="${v}">${l}</button>`
          ).join('')}
        </div>
      </div>
    </div>

    <div class="q-card">
      <div class="eyebrow">Q3 / 7 · 心理壓力測試（最大回撤承受度）</div>
      <h3 style="margin:6px 0 4px">若投入 NT$ ${fmtInt(cap)}，遇到股災時帳面最多暫時下跌多少，你還能不恐慌砍在最低點？</h3>
      ${optCards('maxDD', [
        { v: 8, t: `保守 ≤ -8%（約 -NT$ ${fmtInt(cap * 0.08)}）`, d: '希望波動很小，寧願少賺也不要大跌睡不著。' },
        { v: 15, t: `穩健 ≤ -15%（約 -NT$ ${fmtInt(cap * 0.15)}）`, d: '能接受正常盤整修正，但需要明顯債券保護。' },
        { v: 20, t: `平衡 ≤ -20%（約 -NT$ ${fmtInt(cap * 0.20)}）`, d: '理解股市波動特性，願意在大盤修正時照計畫加碼。' },
        { v: 30, t: `積極 ≤ -30%（約 -NT$ ${fmtInt(cap * 0.30)}）`, d: '目標追求長期最大複利，能承受劇烈回檔不驚慌。' },
      ])}
    </div>

    <div class="q-card">
      <div class="eyebrow">Q4 / 7 · 可投入資金與下單單位</div>
      <h3 style="margin:6px 0 10px">本次預計規劃多少投資本金？後續每月是否定期加碼？</h3>
      <div class="grid g-3">
        <div>
          <label class="card-sub">本次預計投入本金（新台幣）</label>
          <input type="number" id="w-cap" min="10000" max="50000000" step="10000" value="${cap}">
          <div class="chip-group" style="margin-top:8px">
            ${[100000, 300000, 500000, 1000000, 3000000].map(v => `<button type="button" class="chip-btn ${cap === v ? 'on' : ''}" data-setcap="${v}">${v / 10000}萬</button>`).join('')}
          </div>
        </div>
        <div>
          <label class="card-sub">每月定期定額加碼（選填，新台幣）</label>
          <input type="number" id="w-dca" min="0" max="1000000" step="1000" value="${ans.monthlyDca}">
        </div>
        <div>
          <label class="card-sub">下單股數習慣</label>
          <div class="tabs" style="margin-top:2px">
            <button type="button" class="${ans.orderUnit === 'odd' ? 'on' : ''}" data-qf="orderUnit" data-qv="odd">零股精準配置（推薦新手）</button>
            <button type="button" class="${ans.orderUnit === 'lot' ? 'on' : ''}" data-qf="orderUnit" data-qv="lot">整張優先</button>
          </div>
        </div>
      </div>
    </div>

    <div class="q-card">
      <div class="eyebrow">Q5 & Q6 / 7 · 投入精力與選股偏好</div>
      <h3 style="margin:6px 0 4px">每週有多少時間看盤？你偏好哪種選股架構？</h3>
      ${optCards('style', [
        { v: 'passive', t: '完全沒空盯盤（100% 股債 ETF）', d: '只用市值型＋高息低波＋美債 ETF，省時省力免煩惱個股踩雷。' },
        { v: 'core_sat', t: '核心 ETF ＋ 穩健衛星個股（70/30）', d: '七成大盤打底，三成從證交所財報挑優質龍頭或高息股。' },
        { v: 'quant_sat', t: '核心 ETF ＋ 量化波段衛星（55/45）', d: '半數核心打底，搭配基本面＋技術訊號雙過關股並設 ATR 停損。' },
      ])}
      <div style="margin-top:14px">
        <div class="card-sub" style="margin-bottom:6px">選股因子傾向</div>
        <div class="tabs">
          ${[['balanced', '全方位均衡'], ['bluechip', '大型護城河龍頭'], ['dividend', '高殖利率低波動'], ['growth', '營收加速成長動能']].map(([v, l]) =>
            `<button type="button" class="${ans.pickPref === v ? 'on' : ''}" data-qf="pickPref" data-qv="${v}">${l}</button>`
          ).join('')}
        </div>
      </div>
      <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:12px;font-size:13px">
        <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="w-debt" ${ans.avoidHighDebt ? 'checked' : ''}> 自動過濾高負債公司（負債比 &gt; 70%，金控除外）</label>
        <label style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="w-pe" ${ans.avoidHighPe ? 'checked' : ''}> 自動過濾高估值過熱股（本益比 &gt; 42 倍）</label>
      </div>
    </div>

    <div class="q-card">
      <div class="eyebrow">Q7 / 7 · 批次入場節奏偏好</div>
      <h3 style="margin:6px 0 4px">你希望怎麼把這筆資金分批投入市場？</h3>
      ${optCards('entryMode', [
        { v: 'auto_env', t: '依大盤環境自動校準（推薦）', d: `目前市場情緒 ${plan.env.sentiment}（${plan.env.sentimentLabel}），自動調整首批比重與分批數。` },
        { v: 'equal_dca', t: '等額定時分批（4 批 × 25%）', d: '每 3 週固定投入四分之一，分散進場時間，仍有價格下跌的風險。' },
        { v: 'pyramid_dip', t: '金字塔逢回檔加碼（25% → 30% → 45%）', d: '先建底倉，回檔 -5% / -10% 越跌買越多（附時間保底日避免踏空）。' },
      ])}
    </div>

    <div class="card teal-tint" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap">
      <div>
        <div class="eyebrow">即時預覽診斷結果</div>
        <div style="font-size:16px;font-weight:750;margin-top:4px">
          屬性：${plan.allocation.riskLabel} ｜ 建議 股 ${plan.allocation.equityPct}% ／ 債 ${plan.allocation.bondPct}% ／ 現金 ${plan.allocation.cashPct}%
        </div>
        <div class="card-sub">預計配置 ${plan.holdings.length} 檔標的，分 ${plan.tranches.length} 批紀律進場</div>
      </div>
      <button class="btn primary" id="w-go-step1" style="min-height:44px;padding:10px 24px">產生我的股債與選股藍圖 →</button>
    </div>
  `;

  el.querySelectorAll('[data-qf]').forEach(b => b.onclick = () => {
    const f = b.dataset.qf;
    ans[f] = f === 'maxDD' ? Number(b.dataset.qv) : b.dataset.qv;
    overrides.eqPct = null; overrides.cashPct = null;
    redraw();
  });
  el.querySelectorAll('[data-setcap]').forEach(b => b.onclick = () => { ans.capital = Number(b.dataset.setcap); redraw(); });
  el.querySelector('#w-cap').onchange = e => { ans.capital = Math.max(10000, Number(e.target.value) || 300000); redraw(); };
  el.querySelector('#w-dca').onchange = e => { ans.monthlyDca = Math.max(0, Number(e.target.value) || 0); redraw(); };
  el.querySelector('#w-debt').onchange = e => { ans.avoidHighDebt = e.target.checked; redraw(); };
  el.querySelector('#w-pe').onchange = e => { ans.avoidHighPe = e.target.checked; redraw(); };
  el.querySelector('#w-go-step1').onclick = onNext;
}

function renderStepAssetMix(el, ans, overrides, plan, onPrev, onNext, redraw) {
  const al = plan.allocation;
  const donut = renderDonutSvg([
    { label: '股票型資產', value: al.equityPct, color: '#c9788d' },
    { label: '債券防禦資產', value: al.bondPct, color: '#488579' },
    { label: '現金安全墊', value: al.cashPct, color: '#c69137' },
  ], `${al.equityPct}/${al.bondPct}`, '股債比例');

  el.innerHTML = `
    <div class="grid g-12">
      <section class="card c-7">
        <div class="card-head">
          <h3>⚖️ 階段一：股債比與現金安全墊（${al.riskLabel}）</h3>
          <button class="btn sm" id="w-reset-mix">恢復問卷建議值</button>
        </div>
        <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap">
          ${donut}
          <div style="flex:1;min-width:220px;display:grid;gap:12px">
            <div>
              <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px">
                <span style="color:var(--rose-dark)">● 股票型資產（核心 ETF ＋ 衛星股）</span>
                <span>${al.equityPct}% · NT$ ${fmtInt(al.equityAmt)}</span>
              </div>
              <input type="range" id="sl-eq" min="15" max="95" step="5" value="${al.equityPct}">
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px">
                <span style="color:var(--teal-dark)">● 債券防禦資產（美債／投等債 ETF）</span>
                <span>${al.bondPct}% · NT$ ${fmtInt(al.bondAmt)}</span>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${al.bondPct}%;background:var(--teal)"></div></div>
            </div>
            <div>
              <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:4px">
                <span style="color:var(--gold)">● 現金緩衝與加碼彈藥</span>
                <span>${al.cashPct}% · NT$ ${fmtInt(al.cashAmt)}</span>
              </div>
              <input type="range" id="sl-cash" min="0" max="35" step="2" value="${al.cashPct}">
            </div>
          </div>
        </div>
        ${al.ddExceedsTolerance ? `<div class="warn-box" style="margin-top:14px">⚠️ <b>回撤提醒：</b>目前股票比例 ${al.equityPct}% 對應極端空頭預估回撤約 <b>-${al.estBearDD}%</b>，略高於你在 Q3 設定的心理承受上限（-${ans.maxDD}%）。建議調降股票比例或拉長分批週期。</div>` : `<div class="insight" style="margin-top:14px">✅ <b>風險吻合：</b>此股債比在極端空頭情境預估回撤約 <b>-${al.estBearDD}%</b>，落在你的心理承受上限（-${ans.maxDD}%）範圍內。</div>`}
      </section>

      <section class="card c-5">
        <div class="card-head"><h3>🧮 這組比例是怎麼算出來的？</h3></div>
        <ul style="margin:0;padding-left:18px;font-size:13px;line-height:1.95;color:var(--ink-2)">
          ${al.reasons.map(r => `<li>${esc(r)}</li>`).join('')}
        </ul>
        <div class="kpi-strip" style="margin-top:16px">
          <div class="kpi"><label>預估年化波動度</label><strong>${al.portVol}%</strong><small>純股大盤約 19.5%</small></div>
          <div class="kpi hl"><label>預估組合殖利率</label><strong>${al.expectedYieldPct}%</strong><small>年估股債息 NT$ ${fmtInt(al.expectedAnnualDiv)}</small></div>
        </div>
      </section>
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:18px">
      <button class="btn" id="w-prev1">← 回去修改問卷</button>
      <button class="btn primary" id="w-next1">下一步：查看智能選股清單 →</button>
    </div>
  `;

  el.querySelector('#sl-eq').onchange = e => {
    overrides.eqPct = Number(e.target.value);
    if ((overrides.cashPct ?? al.cashPct) + overrides.eqPct > 100) overrides.cashPct = Math.max(0, 100 - overrides.eqPct);
    redraw();
  };
  el.querySelector('#sl-cash').onchange = e => {
    overrides.cashPct = Number(e.target.value);
    if ((overrides.eqPct ?? al.equityPct) + overrides.cashPct > 100) overrides.eqPct = Math.max(10, 100 - overrides.cashPct);
    redraw();
  };
  el.querySelector('#w-reset-mix').onclick = () => { overrides.eqPct = null; overrides.cashPct = null; redraw(); };
  el.querySelector('#w-prev1').onclick = onPrev;
  el.querySelector('#w-next1').onclick = onNext;
}

function renderStepSelection(el, ans, overrides, plan, ctx, onPrev, onNext, redraw) {
  const groups = [
    ['equity_core', '核心股票 ETF（大盤打底／低波高息）'],
    ['bond', '防禦債券 ETF（降波動／領息緩衝）'],
    ['equity_sat', '衛星精選個股（快照中的財報＋量化訊號）'],
  ];

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-head">
        <div>
          <h3>🎯 階段二：已為你篩選的投資標的（共 ${plan.holdings.length} 檔）</h3>
          <div class="card-sub">每檔皆來自台股／ETF 教材庫，可自由移除、檢視 K 線財報，或從下方候補名單加選替換。</div>
        </div>
        <button class="btn sm" id="w-reset-picks">恢復系統推薦名單</button>
      </div>
      ${groups.map(([bk, title]) => {
        const items = plan.holdings.filter(h => h.bucket === bk);
        if (!items.length && bk === 'bond' && plan.allocation.bondPct === 0) return '';
        if (!items.length && bk === 'equity_sat' && ans.style === 'passive') {
          return `<div class="card soft" style="margin-bottom:12px"><b style="font-size:13px">${title}</b><div class="card-sub" style="margin-top:4px">你選擇了「100% 全被動 ETF」，因此未納入個股。想體驗少量個股可點下方候補名單加入，或回問卷切換核心+衛星。</div></div>`;
        }
        return `
          <div style="margin-bottom:16px">
            <div style="font-size:13px;font-weight:750;margin-bottom:8px;color:var(--teal-dark)">${title}（${items.length} 檔）</div>
            <div class="tbl-wrap"><table>
              <thead><tr><th class="tl">標的</th><th class="tl">入選理由與特性</th><th>參考市價</th><th>估殖利率</th><th>年化波動</th><th>操作</th></tr></thead>
              <tbody>
                ${items.map(h => `
                  <tr>
                    <td class="tl"><button class="stock-link" data-open-inst="${h.code}">${esc(h.name)} <small>${h.code}</small></button><div class="card-sub">${esc(h.industry)}</div></td>
                    <td class="tl" style="white-space:normal;max-width:340px">${esc(h.why)} ${h.hasSignal ? '<span class="pill rose" style="padding:2px 6px;font-size:10px">技術過關</span>' : ''}</td>
                    <td class="mono">${fmtNum(h.price, 2)}</td>
                    <td class="mono">${fmtNum(h.yield, 2)}%</td>
                    <td class="mono">${fmtNum(h.volAnnual, 1)}%</td>
                    <td>
                      <button class="btn sm ghost" data-open-inst="${h.code}">看 K 線</button>
                      <button class="btn sm ghost" data-rm-pick="${h.code}" style="color:var(--muted)">移除</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>
          </div>
        `;
      }).join('')}
    </div>

    <div class="card">
      <div class="card-head">
        <h3>➕ 候補優質名單（從快照中的基本面＋訊號資料庫推薦）</h3>
        <span class="card-sub">點擊「＋加入」即可納入你的投資組合並自動重算倉位</span>
      </div>
      <div class="grid g-4">
        ${plan.candidatesAlt.slice(0, 8).map(c => `
          <div class="card soft" style="padding:12px 14px;display:flex;flex-direction:column;gap:6px">
            <div style="display:flex;justify-content:space-between;align-items:baseline">
              <button class="stock-link" data-open-inst="${c.code}">${esc(c.name)} <small>${c.code}</small></button>
              <span class="pill teal" style="padding:2px 7px;font-size:10px">基本面 ${c.fundGrade}</span>
            </div>
            <div class="card-sub">${esc(c.industry)} · 收盤 ${fmtNum(c.close, 2)}</div>
            <div style="font-size:11.5px;color:var(--ink-2)">營收年增 <b>${c.growth != null ? (c.growth >= 0 ? '+' : '') + c.growth.toFixed(1) + '%' : '—'}</b> · PE <b>${c.pe ?? '—'}</b></div>
            <button class="btn sm" data-add-pick="${c.code}" style="margin-top:auto">＋ 加入我的配置</button>
          </div>
        `).join('')}
      </div>
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:18px">
      <button class="btn" id="w-prev2">← 回上一步調整股債比</button>
      <button class="btn primary" id="w-next2">下一步：查看倉位配置與批次入場計畫 →</button>
    </div>
  `;

  el.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  el.querySelectorAll('[data-rm-pick]').forEach(b => b.onclick = () => {
    const code = b.dataset.rmPick;
    overrides.excluded = [...new Set([...(overrides.excluded || []), code])];
    overrides.added = (overrides.added || []).filter(x => x !== code);
    redraw();
  });
  el.querySelectorAll('[data-add-pick]').forEach(b => b.onclick = () => {
    const code = b.dataset.addPick;
    overrides.excluded = (overrides.excluded || []).filter(x => x !== code);
    overrides.added = [...new Set([...(overrides.added || []), code])];
    ctx.toast(`已將 ${code} 加入配置並重算權重`);
    redraw();
  });
  el.querySelector('#w-reset-picks').onclick = () => { overrides.excluded = []; overrides.added = []; redraw(); };
  el.querySelector('#w-prev2').onclick = onPrev;
  el.querySelector('#w-next2').onclick = onNext;
}

function renderStepSizingAndTranches(el, ans, overrides, plan, ctx, onPrev, redraw) {
  const { allocation: al, holdings, stress, tranches, industryBreakdown } = plan;
  const totalFee = holdings.reduce((s, h) => s + h.estFee, 0);

  el.innerHTML = `
    <!-- Action bar -->
    <div class="card rose-tint" style="margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <div>
        <div class="eyebrow">READY TO EXECUTE WITH DISCIPLINE</div>
        <div style="font-size:15px;font-weight:750;margin-top:3px">
          總資金 NT$ ${fmtInt(ans.capital)}（股 ${al.equityPct}% ／ 債 ${al.bondPct}% ／ 現金 ${al.cashPct}%）· ${holdings.length} 檔標的 · 分 ${tranches.length} 批入場
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn primary sm" id="w-act-wl">⭐ 全部加入自選股</button>
        <button class="btn teal sm" id="w-act-alerts">⏰ 一鍵建立回檔到價提醒</button>
        <button class="btn sm" id="w-act-paper">🦆 帶第一批到模擬倉練習</button>
        <button class="btn sm" id="w-act-save">📓 存入研究筆記</button>
        <button class="btn sm" id="w-act-csv">⬇ 匯出 CSV</button>
      </div>
    </div>

    <!-- Stage 3: Position Sizing -->
    <section class="card" style="margin-bottom:16px">
      <div class="card-head">
        <div>
          <h3>📐 階段三：科學化倉位配置表（波動度反比 ＋ 單一標的／產業上限）</h3>
          <div class="card-sub">波動較大的衛星股自動分配較輕權重，並附 ATR 參考停損風險；單一衛星個股上限 15%。估計總手續費約 NT$ ${fmtInt(totalFee)}（以 6 折試算）。</div>
        </div>
      </div>
      <div class="tbl-wrap"><table>
        <thead>
          <tr>
            <th class="tl">標的</th><th class="tl">角色</th><th>目標權重</th><th>分配金額</th>
            <th>參考市價</th><th>建議總股數</th><th>衛星停損價</th><th>單筆最大風險</th>
          </tr>
        </thead>
        <tbody>
          ${holdings.map(h => `
            <tr>
              <td class="tl"><button class="stock-link" data-open-inst="${h.code}">${esc(h.name)} <small>${h.code}</small></button></td>
              <td class="tl"><span class="pill ${h.bucket === 'bond' ? 'teal' : h.bucket === 'equity_core' ? 'purple' : 'rose'}" style="padding:2px 8px;font-size:10.5px">${h.bucketLabel}</span></td>
              <td class="mono"><b>${h.weightPct.toFixed(1)}%</b></td>
              <td class="mono">NT$ ${fmtInt(h.targetAmount)}</td>
              <td class="mono">${fmtNum(h.price, 2)}</td>
              <td class="mono"><b>${fmtInt(h.shares)} 股</b><div class="card-sub">${h.lots ? `${h.lots} 張 ` : ''}${h.oddShares ? `${h.oddShares} 零股` : ''}</div></td>
              <td class="mono">${h.stopLoss ? fmtNum(h.stopLoss, 2) : '長期持有(無硬停損)'}</td>
              <td class="mono">${h.stopLoss ? `<span class="${h.stopRiskPct > 2 ? 'up' : ''}">NT$ ${fmtInt(h.stopRiskAmt)} (${h.stopRiskPct}%)</span>` : '—'}</td>
            </tr>
          `).join('')}
          <tr style="background:var(--soft)">
            <td class="tl"><b>現金安全墊／加碼預備</b></td>
            <td class="tl"><span class="pill gold" style="padding:2px 8px;font-size:10.5px">現金緩衝</span></td>
            <td class="mono"><b>${al.cashPct.toFixed(1)}%</b></td>
            <td class="mono">NT$ ${fmtInt(al.cashAmt)}</td>
            <td colspan="4" class="tl card-sub">留作生活安全緩衝與極端大跌加碼預備，不投入高波動標的。</td>
          </tr>
        </tbody>
      </table></div>
    </section>

    <!-- Stress Test + Industry Concentration -->
    <div class="grid g-2" style="margin-bottom:16px">
      <section class="card">
        <div class="card-head"><h3>🛡️ 組合壓力測試（先看最壞情況，再決定買不買）</h3></div>
        <div class="kpi-strip">
          <div class="kpi"><label>若台股大盤重挫 -15%</label><strong class="down">NT$ ${fmtInt(stress.crash15)}</strong><small>約 ${stress.crash15Pct}%（債券緩衝）</small></div>
          <div class="kpi"><label>若股債同步下跌情境</label><strong class="down">NT$ ${fmtInt(stress.dualKill)}</strong><small>約 ${stress.dualKillPct}%</small></div>
          <div class="kpi"><label>單一最大持股暴跌 -20%</label><strong class="down">NT$ ${fmtInt(stress.single20)}</strong><small>${esc(stress.maxSingleName)}</small></div>
          <div class="kpi"><label>衛星股同時觸發停損</label><strong>NT$ ${fmtInt(stress.totalSatStopRisk)}</strong><small>佔總資金 ${stress.totalSatStopRiskPct}%（上限 6%）</small></div>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h3>🏭 產業與資產集中度檢查</h3></div>
        <div style="display:grid;gap:9px">
          ${industryBreakdown.slice(0, 6).map(x => `
            <div>
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px">
                <span>${esc(x.industry)}</span><b>${x.weightPct}%</b>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, x.weightPct)}%;background:${x.weightPct > 45 ? 'var(--rose)' : 'var(--teal)'}"></div></div>
            </div>
          `).join('')}
        </div>
        <div class="insight" style="margin-top:12px">♻️ <b>再平衡紀律：</b>${esc(plan.rebalanceRule)}</div>
      </section>
    </div>

    <!-- Stage 4: Staged Batch Entry Schedule -->
    <section class="card">
      <div class="card-head">
        <div>
          <h3>🪜 階段四：批次入場執行計畫（價格觸發 ＋ 時間保底雙軌制）</h3>
          <div class="card-sub">把資金分成 ${tranches.length} 批投入：遇到拉回就用便宜價格提前進場；若行情一路走高，到了「時間保底日」就依紀律執行，兼顧安全感與不踏空。</div>
        </div>
        <div class="tabs">
          ${[['auto_env', '依環境自動'], ['equal_dca', '4 批等額'], ['pyramid_dip', '金字塔逢低']].map(([v, l]) =>
            `<button class="${ans.entryMode === v ? 'on' : ''}" data-emode="${v}">${l}</button>`
          ).join('')}
        </div>
      </div>

      ${tranches.map(t => `
        <div class="tranche-card">
          <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px">
            <div>
              <span class="pill teal" style="margin-right:8px">第 ${t.no} 批 · ${t.pct}%</span>
              <b style="font-size:14.5px">${esc(t.trigger)}</b>
            </div>
            <div class="mono" style="font-size:13px">
              本批投入 <b>NT$ ${fmtInt(t.amount)}</b> · 時間保底日 <b>${t.fallbackDate}</b> · 投後剩餘現金 NT$ ${fmtInt(t.remainingCash)}
            </div>
          </div>
          <div class="card-sub" style="margin-bottom:8px">🦆 ${esc(t.note)}</div>
          <div class="tbl-wrap"><table>
            <thead><tr><th class="tl">標的</th><th class="tl">類別</th><th>建議參考價（${t.dipPct === 0 ? '市價區' : t.dipPct + '%'}）</th><th>本批金額</th><th>本批建議股數</th></tr></thead>
            <tbody>
              ${t.orders.map(o => `
                <tr>
                  <td class="tl"><b>${esc(o.name)}</b> <span class="card-sub">${o.code}</span></td>
                  <td class="tl card-sub">${o.bucketLabel}</td>
                  <td class="mono">${fmtNum(o.targetPx, 2)}</td>
                  <td class="mono">NT$ ${fmtInt(o.sliceAmt)}</td>
                  <td class="mono"><b>${fmtInt(o.qty)} 股</b></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        </div>
      `).join('')}
    </section>

    <div style="display:flex;justify-content:space-between;margin-top:18px">
      <button class="btn" id="w-prev3">← 回上一步調整選股</button>
      <button class="btn ghost" id="w-redo">↺ 重新填寫問卷</button>
    </div>
  `;

  el.querySelectorAll('[data-open-inst]').forEach(b => b.onclick = () => ctx.openInstrument(b.dataset.openInst));
  el.querySelectorAll('[data-emode]').forEach(b => b.onclick = () => { ans.entryMode = b.dataset.emode; redraw(); });
  el.querySelector('#w-prev3').onclick = onPrev;
  el.querySelector('#w-redo').onclick = () => { ctx.state.wizardStep = 0; ctx.navigate('wizard'); };

  // One-click integrations!
  el.querySelector('#w-act-wl').onclick = () => {
    let added = 0;
    for (const h of holdings) {
      if (!ctx.isWatched(h.code)) { ctx.toggleWatch(h.code, true); added++; }
    }
    ctx.toast(`已將 ${added} 檔新標的加入自選股（共 ${holdings.length} 檔已在清單）`);
  };

  el.querySelector('#w-act-alerts').onclick = () => {
    const dipTranches = tranches.filter(t => t.dipPct < 0);
    let cnt = 0;
    for (const t of dipTranches.slice(0, 2)) {
      for (const o of t.orders) {
        ctx.addPriceAlert({ code: o.code, above: null, below: o.targetPx, note: `新手配置第 ${t.no} 批（回檔 ${t.dipPct}%）買進 ${o.qty} 股` });
        cnt++;
      }
    }
    ctx.toast(`已自動建立 ${cnt} 筆分批回檔到價提醒，可於右上角「⏰ 到價提醒」管理！`);
  };

  el.querySelector('#w-act-paper').onclick = () => {
    const first = tranches[0]?.orders[0];
    if (first) {
      ctx.state.paperPreset = { code: first.code, qty: first.qty, reason: `新手問卷配置第 1 批底倉：${first.name} (${al.equityPct}/${al.bondPct} 方案)` };
    }
    ctx.navigate('paper');
    ctx.toast('已將第 1 批標的帶入等等鴨模擬交易室！');
  };

  el.querySelector('#w-act-save').onclick = () => {
    ctx.addJournalNote({
      title: `新手配置計畫｜${al.riskLabel}（股 ${al.equityPct}% / 債 ${al.bondPct}% / 現 ${al.cashPct}%）`,
      text: `投入本金 NT$ ${fmtInt(ans.capital)}，每月加碼 NT$ ${fmtInt(ans.monthlyDca)}。標的：${holdings.map(h => `${h.name}(${h.code}) ${h.weightPct}%`).join('、')}。分 ${tranches.length} 批進場。`,
      payload: { allocation: al, holdings, tranches: tranches.map(t => ({ no: t.no, pct: t.pct, fallbackDate: t.fallbackDate, amount: t.amount })) },
    });
    ctx.toast('已儲存完整配置方案至「我的研究筆記」！');
  };

  el.querySelector('#w-act-csv').onclick = () => {
    const rows = [['批次', '觸發條件', '時間保底日', '代號', '名稱', '角色', '參考價', '本批金額(TWD)', '建議股數']];
    for (const t of tranches) {
      for (const o of t.orders) {
        rows.push([`第${t.no}批(${t.pct}%)`, t.trigger, t.fallbackDate, o.code, o.name, o.bucketLabel, o.targetPx, o.sliceAmt, o.qty]);
      }
    }
    const csv = '\ufeff' + rows.map(r => r.map(v => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `wait-duck-新手配置計畫-${al.equityPct}-${al.bondPct}.csv`;
    a.click();
    ctx.toast('已匯出新手分批配置 CSV 計畫書！');
  };
}
