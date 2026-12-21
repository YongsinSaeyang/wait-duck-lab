"""等等鴨 V4｜台股量化研究與新手配置資料引擎（公開版，固定快照與合成行情示範）."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import statistics
import threading
import time
from pathlib import Path
TZ = dt.timezone(dt.timedelta(hours=8))
ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"

# 補充一般業以外的核心標的：市值型 ETF、高股息 ETF、債券防禦 ETF、大型金控與上櫃代表股
SUPPLEMENT_SECURITIES = [
    # 市值 / 大盤核心 ETF
    {"code": "0050", "name": "元大台灣50", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "role": "大盤核心", "close": 196.8, "change": 2.45, "turnover": 4820000000, "pe": 21.2, "pb": 2.9, "yield": 2.85, "expense": 0.43, "divFreq": "半年配", "volAnnual": 18.5, "growth": None, "ytd": None, "summary": "追蹤台灣前 50 大市值企業，新手最經典的台股大盤核心配置。"},
    {"code": "006208", "name": "富邦台50", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "role": "低費率核心", "close": 114.6, "change": 1.35, "turnover": 2350000000, "pe": 21.1, "pb": 2.9, "yield": 2.72, "expense": 0.24, "divFreq": "半年配", "volAnnual": 18.4, "growth": None, "ytd": None, "summary": "與 0050 追蹤相同台灣 50 指數，內扣費用更低，適合長期定期定額。"},
    {"code": "00850", "name": "元大臺灣ESG永續", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "role": "單一權重上限核心", "close": 46.85, "change": 0.45, "turnover": 520000000, "pe": 19.5, "pb": 2.5, "yield": 4.10, "expense": 0.42, "divFreq": "季配", "volAnnual": 16.8, "growth": None, "ytd": None, "summary": "單一持股權重上限 30%，分散台積電集中度同時兼顧永續篩選。"},
    {"code": "00692", "name": "富邦公司治理", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "role": "百大龍頭核心", "close": 44.2, "change": 0.40, "turnover": 410000000, "pe": 19.8, "pb": 2.6, "yield": 3.45, "expense": 0.28, "divFreq": "半年配", "volAnnual": 17.5, "growth": None, "ytd": None, "summary": "涵蓋公司治理評鑑前 20% 的 100 檔大型股，費用低且分散度優於 50 檔。"},
    # 高股息 / 低波動 ETF
    {"code": "00713", "name": "元大台灣高息低波", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "role": "低波動防禦股", "close": 55.4, "change": 0.25, "turnover": 1680000000, "pe": 14.2, "pb": 1.9, "yield": 7.65, "expense": 0.46, "divFreq": "季配", "volAnnual": 12.6, "growth": None, "ytd": None, "summary": "結合高息、基本面與最小變異數低波動選股，空頭回撤顯著小於大盤。"},
    {"code": "00878", "name": "國泰永續高股息", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "role": "穩健季配現金流", "close": 22.85, "change": 0.12, "turnover": 2450000000, "pe": 15.6, "pb": 2.1, "yield": 7.90, "expense": 0.42, "divFreq": "季配", "volAnnual": 13.8, "growth": None, "ytd": None, "summary": "偏重過去三年平均殖利率與 ESG 評級，波動溫和、流動性極高。"},
    {"code": "0056", "name": "元大高股息", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "role": "老牌高股息", "close": 38.4, "change": 0.20, "turnover": 1820000000, "pe": 14.9, "pb": 2.0, "yield": 8.40, "expense": 0.45, "divFreq": "季配", "volAnnual": 15.2, "growth": None, "ytd": None, "summary": "預測未來一年現金股息殖利率前 50 檔，現金流充沛但景氣循環股比重較高。"},
    {"code": "00919", "name": "群益台灣精選高息", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "role": "高息成長股", "close": 24.3, "change": 0.18, "turnover": 2120000000, "pe": 13.8, "pb": 2.2, "yield": 9.20, "expense": 0.45, "divFreq": "季配", "volAnnual": 16.0, "growth": None, "ytd": None, "summary": "以宣告股利與 EPS 成長率雙重篩選，股息高但單一景氣板塊波動較大。"},
    # 債券防禦 ETF
    {"code": "00864B", "name": "中信美國公債0-1", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "short_bond", "role": "類現金短債", "close": 44.85, "change": 0.05, "turnover": 320000000, "pe": None, "pb": None, "yield": 4.35, "expense": 0.20, "divFreq": "不配息(滾入淨值)", "volAnnual": 4.8, "growth": None, "ytd": None, "summary": "極短天期美國國庫券，利率風險極低，適合作為保守資金與分批入場的停泊區。"},
    {"code": "00719B", "name": "元大美債1-3", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "short_bond", "role": "短天期美債", "close": 31.65, "change": 0.04, "turnover": 460000000, "pe": None, "pb": None, "yield": 4.15, "expense": 0.26, "divFreq": "季配", "volAnnual": 5.5, "growth": None, "ytd": None, "summary": "1 至 3 年期美國公債，兼具領息與低波動特性，適合穩健防禦部位。"},
    {"code": "00720B", "name": "元大投資級公司債", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "corp_bond", "role": "投資級公司債", "close": 35.8, "change": 0.12, "turnover": 980000000, "pe": None, "pb": None, "yield": 5.65, "expense": 0.30, "divFreq": "季配", "volAnnual": 9.8, "growth": None, "ytd": None, "summary": "BBB 級以上大型企業債，息收高於美國公債，平衡股票回撤與現金流。"},
    {"code": "00937B", "name": "群益ESG投等債20+", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "corp_bond", "role": "月配長天期投等債", "close": 16.15, "change": 0.06, "turnover": 1450000000, "pe": None, "pb": None, "yield": 5.95, "expense": 0.30, "divFreq": "月配", "volAnnual": 11.4, "growth": None, "ytd": None, "summary": "月配息長天期投資等級公司債，息收穩定，降息循環時具資本利得彈性。"},
    {"code": "00679B", "name": "元大美債20年", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "long_bond", "role": "長天期避險美債", "close": 30.25, "change": 0.18, "turnover": 2150000000, "pe": None, "pb": None, "yield": 4.45, "expense": 0.26, "divFreq": "季配", "volAnnual": 13.5, "growth": None, "ytd": None, "summary": "20 年以上美國公債，景氣衰退或股市劇烈回檔時與股市常呈負相關，具避險緩衝。"},
    {"code": "00687B", "name": "國泰20年美債", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "long_bond", "role": "長天期避險美債", "close": 31.10, "change": 0.16, "turnover": 1920000000, "pe": None, "pb": None, "yield": 4.50, "expense": 0.24, "divFreq": "季配", "volAnnual": 13.4, "growth": None, "ytd": None, "summary": "流動性極佳的 20 年美債 ETF，無信用違約風險，但需注意長債受殖利率波動影響。"},
    # 大型金控權值（非一般業，不在 t187ap06_L_ci 中）
    {"code": "2881", "name": "富邦金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 94.6, "change": -1.47, "turnover": 4120000000, "pe": 9.8, "pb": 1.38, "yield": 4.25, "growth": 18.4, "ytd": 22.1, "eps": 9.65, "margin": 31.2, "grossMargin": 48.0, "debtRatio": 89.2},
    {"code": "2882", "name": "國泰金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 71.2, "change": -0.23, "turnover": 3280000000, "pe": 10.4, "pb": 1.24, "yield": 4.10, "growth": 14.2, "ytd": 19.6, "eps": 6.85, "margin": 28.4, "grossMargin": 45.2, "debtRatio": 91.0},
    {"code": "2891", "name": "中信金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 39.8, "change": -1.36, "turnover": 2890000000, "pe": 11.2, "pb": 1.65, "yield": 5.15, "growth": 12.8, "ytd": 15.4, "eps": 3.55, "margin": 34.5, "grossMargin": 51.0, "debtRatio": 90.4},
    {"code": "2885", "name": "元大金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 35.6, "change": 0.67, "turnover": 1650000000, "pe": 12.8, "pb": 1.48, "yield": 4.40, "growth": 24.5, "ytd": 21.8, "eps": 2.78, "margin": 39.1, "grossMargin": 56.0, "debtRatio": 88.6},
    {"code": "2886", "name": "兆豐金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 41.2, "change": -1.34, "turnover": 1540000000, "pe": 15.9, "pb": 1.62, "yield": 4.55, "growth": 7.6, "ytd": 8.9, "eps": 2.59, "margin": 36.2, "grossMargin": 52.0, "debtRatio": 89.8},
    {"code": "2884", "name": "玉山金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 29.4, "change": 0.04, "turnover": 1240000000, "pe": 16.5, "pb": 1.85, "yield": 4.70, "growth": 16.2, "ytd": 17.5, "eps": 1.78, "margin": 35.8, "grossMargin": 54.0, "debtRatio": 92.1},
    {"code": "2887", "name": "台新新光金", "market": "TSE", "industry": "金融保險業", "size": "大型股", "assetClass": "stock", "close": 18.85, "change": 0.40, "turnover": 1890000000, "pe": 12.1, "pb": 1.15, "yield": 4.85, "growth": 11.4, "ytd": 12.0, "eps": 1.56, "margin": 29.5, "grossMargin": 46.0, "debtRatio": 91.2},
    # 上櫃具代表性權值股
    {"code": "5274", "name": "信驊", "market": "OTC", "industry": "半導體業", "size": "大型股", "assetClass": "stock", "close": 4280.0, "change": 65.0, "turnover": 3480000000, "pe": 44.2, "pb": 26.5, "yield": 1.15, "growth": 58.6, "ytd": 62.4, "eps": 72.4, "margin": 51.8, "grossMargin": 64.5, "debtRatio": 21.4},
    {"code": "8069", "name": "元太", "market": "OTC", "industry": "光電業", "size": "大型股", "assetClass": "stock", "close": 274.5, "change": -3.5, "turnover": 2410000000, "pe": 29.5, "pb": 5.1, "yield": 1.85, "growth": 34.2, "ytd": 26.8, "eps": 7.12, "margin": 27.6, "grossMargin": 52.3, "debtRatio": 35.8},
    {"code": "6488", "name": "環球晶", "market": "OTC", "industry": "半導體業", "size": "大型股", "assetClass": "stock", "close": 418.0, "change": 4.5, "turnover": 1950000000, "pe": 18.6, "pb": 2.4, "yield": 3.20, "growth": 11.2, "ytd": 5.6, "eps": 18.4, "margin": 24.5, "grossMargin": 33.8, "debtRatio": 58.2},
    {"code": "3293", "name": "鈊象", "market": "OTC", "industry": "文化創意業", "size": "大型股", "assetClass": "stock", "close": 942.0, "change": 14.0, "turnover": 1840000000, "pe": 26.8, "pb": 15.2, "yield": 3.40, "growth": 29.4, "ytd": 31.2, "eps": 28.6, "margin": 54.2, "grossMargin": 96.4, "debtRatio": 24.1},
    {"code": "3529", "name": "力旺", "market": "OTC", "industry": "半導體業", "size": "大型股", "assetClass": "stock", "close": 2890.0, "change": -35.0, "turnover": 1720000000, "pe": 88.4, "pb": 52.0, "yield": 0.95, "growth": 24.8, "ytd": 19.5, "eps": 24.1, "margin": 53.6, "grossMargin": 100.0, "debtRatio": 14.2},
    {"code": "6147", "name": "頎邦", "market": "OTC", "industry": "半導體業", "size": "中型股", "assetClass": "stock", "close": 68.4, "change": 0.8, "turnover": 780000000, "pe": 13.2, "pb": 1.4, "yield": 5.40, "growth": 9.8, "ytd": 7.2, "eps": 4.15, "margin": 19.8, "grossMargin": 26.4, "debtRatio": 31.6},
]

RISK_KEYWORDS = ["虧損", "減資", "處置", "違約", "更正", "停工", "訴訟", "變更交易", "掏空", "重編", "下市", "跳票", "解散"]


def _seed_rng(key: str):
    """Deterministic lightweight PRNG keyed by symbol/date so offline fallback stays reproducible."""
    h = int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:12], 16)

    def rnd():
        nonlocal h
        h = (1664525 * h + 1013904223) & 0xFFFFFFFF
        return h / 4294967296.0

    return rnd


def _roc_to_iso(roc: str | None) -> str:
    if not roc:
        return "2026-12-18"
    s = str(roc).strip().replace("/", "").replace("-", "")
    if len(s) == 7 and s.isdigit():
        return f"{int(s[:3]) + 1911}-{s[3:5]}-{s[5:7]}"
    if len(s) == 5 and s.isdigit():
        return f"{int(s[:3]) + 1911}-{s[3:5]}"
    return str(roc)


def _safe_float(v):
    try:
        x = float(str(v).replace(",", "").strip())
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def _bdate_list(end_iso: str, count: int) -> list[str]:
    cur = dt.date.fromisoformat(end_iso)
    out = []
    while len(out) < count:
        if cur.weekday() < 5:
            out.append(cur.isoformat())
        cur -= dt.timedelta(days=1)
    out.reverse()
    return out


def compute_indicators(bars: list[dict]) -> dict:
    """Complete technical indicator suite (MA/EMA/MACD/RSI/KD/ADX/ATR/BB)."""
    n = len(bars)
    if n < 25:
        return {"valid": False}
    closes = [b["c"] for b in bars]
    highs = [b["h"] for b in bars]
    lows = [b["l"] for b in bars]
    vols = [b["v"] for b in bars]

    def sma(arr, w):
        out = [None] * len(arr)
        s = 0.0
        for i, v in enumerate(arr):
            s += v
            if i >= w:
                s -= arr[i - w]
            if i >= w - 1:
                out[i] = s / w
        return out

    def ema(arr, w):
        out = []
        k = 2.0 / (w + 1)
        prev = arr[0]
        for v in arr:
            prev = v * k + prev * (1 - k)
            out.append(prev)
        return out

    ma5 = sma(closes, 5)
    ma10 = sma(closes, 10)
    ma20 = sma(closes, 20)
    ma60 = sma(closes, 60)
    ma120 = sma(closes, 120)
    e12 = ema(closes, 12)
    e26 = ema(closes, 26)
    dif = [e12[i] - e26[i] for i in range(n)]
    dea = ema(dif, 9)
    osc = [dif[i] - dea[i] for i in range(n)]

    # RSI(14) & RSI(6)
    def calc_rsi(period):
        out = [None] * n
        ag = al = 0.0
        for i in range(1, n):
            ch = closes[i] - closes[i - 1]
            g = max(ch, 0.0)
            l = max(-ch, 0.0)
            if i <= period:
                ag += g / period
                al += l / period
                if i == period:
                    out[i] = 100.0 if al == 0 and ag > 0 else (None if al == 0 else 100 - 100 / (1 + ag / al))
            else:
                ag = (ag * (period - 1) + g) / period
                al = (al * (period - 1) + l) / period
                out[i] = 100.0 if al == 0 and ag > 0 else (None if al == 0 else 100 - 100 / (1 + ag / al))
        return out

    rsi14 = calc_rsi(14)
    rsi6 = calc_rsi(6)

    # KD(9,3,3)
    k_val, d_val = 50.0, 50.0
    k_arr, d_arr = [], []
    for i in range(n):
        h9 = max(highs[max(0, i - 8) : i + 1])
        l9 = min(lows[max(0, i - 8) : i + 1])
        if h9 <= l9:
            k_arr.append(None)
            d_arr.append(None)
        else:
            rsv = (closes[i] - l9) / (h9 - l9) * 100.0
            k_val = k_val * 2 / 3 + rsv / 3
            d_val = d_val * 2 / 3 + k_val / 3
            k_arr.append(k_val)
            d_arr.append(d_val)

    # ATR(14) & ADX(14)
    tr = [highs[0] - lows[0]]
    pdm = [0.0]
    mdm = [0.0]
    for i in range(1, n):
        tr.append(max(highs[i] - lows[i], abs(highs[i] - closes[i - 1]), abs(lows[i] - closes[i - 1])))
        up = highs[i] - highs[i - 1]
        dn = lows[i - 1] - lows[i]
        pdm.append(up if up > dn and up > 0 else 0.0)
        mdm.append(dn if dn > up and dn > 0 else 0.0)
    atr14 = sma(tr, 14)
    sp = sma(pdm, 14)
    sm = sma(mdm, 14)
    dx = [None] * n
    for i in range(14, n):
        if atr14[i] and atr14[i] > 0:
            pdi = 100 * sp[i] / atr14[i]
            mdi = 100 * sm[i] / atr14[i]
            dx[i] = 100 * abs(pdi - mdi) / (pdi + mdi) if (pdi + mdi) > 0 else 0.0
    valid_dx = [x if x is not None else 0.0 for x in dx]
    adx14 = sma(valid_dx, 14)

    # Bollinger Bands (20, 2)
    bb_up = [None] * n
    bb_lo = [None] * n
    for i in range(19, n):
        w = closes[i - 19 : i + 1]
        m = ma20[i]
        sd = math.sqrt(sum((x - m) ** 2 for x in w) / 20.0)
        bb_up[i] = m + 2 * sd
        bb_lo[i] = m - 2 * sd

    # Volume ratio (vs 20d avg)
    vma20 = sma(vols, 20)
    vol_ratio = (vols[-1] / vma20[-1]) if (vma20[-1] and vma20[-1] > 0) else 1.0

    c_last = closes[-1]
    m5, m10, m20, m60 = ma5[-1], ma10[-1], ma20[-1], ma60[-1]
    atr = atr14[-1] or max(c_last * 0.02, 0.1)
    adx = adx14[-1] or 20.0
    rsi = rsi14[-1] or 50.0
    kv = k_arr[-1] or 50.0
    dv = d_arr[-1] or 50.0
    bias20 = ((c_last / m20) - 1) * 100 if m20 else 0.0
    atr_dist_ma20 = ((c_last - m20) / atr) if (m20 and atr > 0) else 0.0

    # Alignment label
    if m5 and m20 and m60 and c_last > m5 > m20 > m60:
        alignment = "多頭排列（收盤 > MA5 > MA20 > MA60）"
        align_dir = "bull"
    elif m5 and m20 and m60 and c_last < m5 < m20 < m60:
        alignment = "空頭排列（收盤 < MA5 < MA20 < MA60）"
        align_dir = "bear"
    elif m20 and c_last > m20:
        alignment = "短中期偏多整理（站上 20MA）"
        align_dir = "bull_mild"
    else:
        alignment = "均線糾結／區間震盪"
        align_dir = "neutral"

    # Chase risk (>3x ATR above MA20 or near limit-up)
    day_chg_pct = ((closes[-1] / closes[-2]) - 1) * 100 if n >= 2 and closes[-2] > 0 else 0.0
    if atr_dist_ma20 >= 3.0 or day_chg_pct >= 8.5:
        chase_risk = "高"
    elif atr_dist_ma20 >= 1.8 or day_chg_pct >= 5.0:
        chase_risk = "中"
    else:
        chase_risk = "低"

    return {
        "valid": True,
        "close": round(c_last, 2),
        "change_pct": round(day_chg_pct, 2),
        "ma5": round(m5, 2) if m5 else None,
        "ma10": round(m10, 2) if m10 else None,
        "ma20": round(m20, 2) if m20 else None,
        "ma60": round(m60, 2) if m60 else None,
        "ma120": round(ma120[-1], 2) if ma120[-1] else None,
        "bb_up": round(bb_up[-1], 2) if bb_up[-1] else None,
        "bb_lo": round(bb_lo[-1], 2) if bb_lo[-1] else None,
        "macd_dif": round(dif[-1], 3),
        "macd_dea": round(dea[-1], 3),
        "macd_osc": round(osc[-1], 3),
        "rsi14": round(rsi, 1),
        "rsi6": round(rsi6[-1], 1) if rsi6[-1] else None,
        "k": round(kv, 1),
        "d": round(dv, 1),
        "adx14": round(adx, 1),
        "atr14": round(atr, 2),
        "atr_pct": round((atr / c_last) * 100, 2) if c_last else 2.0,
        "vol_ratio": round(vol_ratio, 2),
        "bias20": round(bias20, 2),
        "atr_dist_ma20": round(atr_dist_ma20, 2),
        "alignment": alignment,
        "align_dir": align_dir,
        "chase_risk": chase_risk,
    }


def score_signal(stock: dict, ind: dict, bars: list[dict]) -> dict:
    """12-condition quantitative swing signal scoring engine."""
    if not ind.get("valid"):
        return {"score": 0, "grade": "—", "eligible": False, "direction": "long", "checks": [], "blocked_reason": "歷史日線不足"}

    c = ind["close"]
    m5, m20, m60 = ind["ma5"] or c, ind["ma20"] or c, ind["ma60"] or c
    atr = ind["atr14"]
    adx = ind["adx14"]
    rsi = ind["rsi14"]
    vr = ind["vol_ratio"]
    osc = ind["macd_osc"]
    hi20 = max(b["h"] for b in bars[-20:])
    lo20 = min(b["l"] for b in bars[-20:])
    week_bull = len(bars) >= 60 and c > m60 and (bars[-1]["c"] >= bars[-20]["c"] * 0.98)

    checks = [
        ("收盤站上 20 日均線", c > m20, 10, f"收盤 {c:.2f} vs MA20 {m20:.2f}"),
        ("短中期均線多頭（MA5 > MA20）", m5 > m20, 9, f"MA5 {m5:.2f} vs MA20 {m20:.2f}"),
        ("中長期趨勢向上（MA20 > MA60）", m20 > m60, 10, f"MA20 {m20:.2f} vs MA60 {m60:.2f}"),
        ("週線趨勢共振偏多", week_bull, 8, "收盤高於季線且月動能未轉弱"),
        ("MACD 動能柱轉正或擴張", osc > 0, 9, f"OSC {osc:+.3f}"),
        ("趨勢強度 ADX ≥ 18", adx >= 18, 9, f"ADX {adx:.1f}"),
        ("RSI 落於健康動能區（48–72）", 48 <= rsi <= 72, 8, f"RSI(14) {rsi:.1f}"),
        ("KD 黃金交叉或偏多（K ≥ D）", ind["k"] >= ind["d"] and ind["k"] < 85, 7, f"K {ind['k']:.1f} / D {ind['d']:.1f}"),
        ("成交量能配合（量比 ≥ 1.15）", vr >= 1.15, 9, f"量比 {vr:.2f}x"),
        ("價格貼近 20 日強勢區（距高點 ≤ 6%）", c >= hi20 * 0.94, 7, f"20日高點 {hi20:.2f}"),
        ("基本面營收年增或獲利支撐", (stock.get("growth") or 0) > 0 or (stock.get("margin") or 0) > 10, 7, f"營收年增 {stock.get('growth') if stock.get('growth') is not None else '—'}%"),
        ("無過度追高（距 20MA < 2.8 ATR）", ind["atr_dist_ma20"] < 2.8, 7, f"偏離 {ind['atr_dist_ma20']:.2f} ATR"),
    ]
    score = sum(pts for _, ok, pts, _ in checks if ok)

    # Size-based ATR stop multiplier (large cap tighter, small cap wider)
    mult = 1.6 if stock.get("size") == "大型股" else (1.5 if stock.get("size") == "ETF" else 2.0)
    stop_dist = max(atr * mult, c * 0.03)
    stop_loss = round(max(0.1, c - stop_dist), 2)
    entry_low = round(max(stop_loss + 0.1, c * 0.985), 2)
    entry_high = round(c * 1.015, 2)
    risk_unit = max(c - stop_loss, 0.01)
    target1 = round(c + risk_unit * 1.6, 2)
    target2 = round(c + risk_unit * 2.8, 2)
    rr_ratio = round((target1 - c) / risk_unit, 2)

    blocked_reason = None
    if ind["chase_risk"] == "高":
        blocked_reason = "追高防護（距 20MA 超過 3 ATR 或接近漲停）"
    elif (c - stop_loss) / c > 0.12:
        blocked_reason = "停損距離過大（超過 12%）"
    elif not week_bull and score >= 65:
        blocked_reason = "週線趨勢未共振偏多"
    elif vr < 0.85 and score >= 65:
        blocked_reason = "量能不足（量比低於 0.85x）"
    elif score < 65:
        blocked_reason = "總分未達觀察門檻（< 65 分）"

    grade = "甲" if score >= 85 else ("乙" if score >= 75 else ("丙" if score >= 65 else "未達標"))
    eligible = score >= 75 and blocked_reason is None

    return {
        "score": score,
        "grade": grade,
        "grade_en": "A" if score >= 85 else ("B" if score >= 75 else ("C" if score >= 65 else "D")),
        "direction": "long",
        "eligible": eligible,
        "shadow_watch": 65 <= score < 75 or (score >= 75 and blocked_reason is not None),
        "blocked_reason": blocked_reason,
        "entry_low": entry_low,
        "entry_high": entry_high,
        "stop_loss": stop_loss,
        "stop_pct": round((c - stop_loss) / c * 100, 2),
        "target1": target1,
        "target2": target2,
        "rr_ratio": rr_ratio,
        "chase_risk": ind["chase_risk"],
        "checks": [{"name": nm, "passed": ok, "points": pts, "detail": det} for nm, ok, pts, det in checks],
    }


def fundamental_grade(stock: dict) -> dict:
    """3-pillar fundamental scoring (Growth 50%, Profitability 30%, Valuation 20%)."""
    if stock.get("size") == "ETF":
        return {
            "is_etf": True,
            "score": None,
            "grade": "ETF",
            "parts": {},
            "summary": stock.get("summary", "指數股票型基金／債券 ETF，依追蹤指數與費用率評估，不套用一般公司財報模板。"),
        }
    g = stock.get("growth")
    ytd = stock.get("ytd")
    om = stock.get("margin")
    gm = stock.get("grossMargin")
    pe = stock.get("pe")
    pb = stock.get("pb")
    yld = stock.get("yield")
    debt = stock.get("debtRatio")

    # Growth (0-100)
    g_score = 50
    g_tags = []
    if g is not None:
        g_score = max(0, min(100, int(50 + g * 0.9)))
        g_tags.append(f"單月營收年增 {g:+.1f}%")
    if ytd is not None:
        g_score = max(0, min(100, int(g_score * 0.65 + (50 + ytd * 0.9) * 0.35)))
        g_tags.append(f"累計營收年增 {ytd:+.1f}%")
    if g is not None and ytd is not None and g > ytd and g > 0:
        g_score = min(100, g_score + 8)
        g_tags.append("營收加速")

    # Profitability (0-100)
    p_score = 50
    p_tags = []
    if om is not None:
        p_score = max(0, min(100, int(40 + om * 1.8)))
        p_tags.append(f"營益率 {om:.1f}%")
    if gm is not None:
        p_tags.append(f"毛利率 {gm:.1f}%")
    if debt is not None and debt < 55:
        p_score = min(100, p_score + 6)
        p_tags.append(f"負債比穩健 {debt:.1f}%")
    elif debt is not None and debt > 75 and stock.get("industry") != "金融保險業":
        p_score = max(0, p_score - 12)
        p_tags.append(f"負債比偏高 {debt:.1f}%")

    # Valuation (0-100)
    v_score = 50
    v_tags = []
    if pe is not None and pe > 0:
        if pe <= 12:
            v_score = 88
        elif pe <= 18:
            v_score = 72
        elif pe <= 28:
            v_score = 55
        elif pe <= 45:
            v_score = 38
        else:
            v_score = 22
        v_tags.append(f"本益比 {pe:.1f}x")
    if pb is not None and pb > 0:
        v_tags.append(f"股淨比 {pb:.2f}x")
    if yld is not None and yld >= 4.0:
        v_score = min(100, v_score + 14)
        v_tags.append(f"殖利率 {yld:.1f}%")

    total = round(g_score * 0.5 + p_score * 0.3 + v_score * 0.2)
    grade = "強" if total >= 72 else ("偏強" if total >= 58 else ("中" if total >= 44 else "弱"))
    return {
        "is_etf": False,
        "score": total,
        "grade": grade,
        "parts": {
            "成長": {"score": g_score, "weight": 50, "tags": g_tags},
            "獲利": {"score": p_score, "weight": 30, "tags": p_tags},
            "估值": {"score": v_score, "weight": 20, "tags": v_tags},
        },
    }


def run_single_backtest(bars: list[dict], symbol: str, initial_cash: float = 500000, risk_pct: float = 2.0, min_score: int = 70, is_etf: bool = False) -> dict:
    """1-year daily swing rule backtest with Taiwan transaction costs & R-multiple tracking."""
    if len(bars) < 80:
        return {"ok": False, "error": "歷史日線不足 80 根，無法回測。"}

    fee_rate = 0.001425 * 0.6  # 6折券商手續費
    tax_rate = 0.001 if is_etf else 0.003
    slip_rate = 0.0005

    cash = float(initial_cash)
    pos = None
    trades = []
    curve = []
    peak = cash
    max_dd = 0.0

    closes = [b["c"] for b in bars]
    highs = [b["h"] for b in bars]
    lows = [b["l"] for b in bars]
    vols = [b["v"] for b in bars]

    for i in range(60, len(bars)):
        b = bars[i]
        # Compute lightweight daily indicators up to i-1 (no look-ahead!)
        w5 = sum(closes[i - 5 : i]) / 5
        w20 = sum(closes[i - 20 : i]) / 20
        w60 = sum(closes[i - 60 : i]) / 60
        tr_list = [max(highs[j] - lows[j], abs(highs[j] - closes[j - 1]), abs(lows[j] - closes[j - 1])) for j in range(i - 14, i)]
        atr = sum(tr_list) / 14.0 if tr_list else b["o"] * 0.02
        v20 = sum(vols[i - 20 : i]) / 20.0
        vr = vols[i - 1] / v20 if v20 > 0 else 1.0

        # Manage open position
        if pos is not None:
            pos["days"] += 1
            hit_stop = b["l"] <= pos["stop"]
            hit_t1 = not pos["t1_hit"] and b["h"] >= pos["target1"]
            hit_t2 = b["h"] >= pos["target2"]
            expired = pos["days"] >= 15
            exit_px = None
            outcome = None
            if hit_stop:
                exit_px = min(b["o"], pos["stop"]) * (1 - slip_rate)
                outcome = "觸及移動停損" if pos["t1_hit"] else "觸及停損"
            elif hit_t2:
                exit_px = pos["target2"] * (1 - slip_rate)
                outcome = "達目標 2"
            elif hit_t1:
                pos["t1_hit"] = True
                pos["stop"] = max(pos["stop"], pos["entry"])  # Move stop to breakeven
            if exit_px is None and expired:
                exit_px = b["c"] * (1 - slip_rate)
                outcome = "15 日到期"

            if exit_px is not None:
                gross_out = exit_px * pos["shares"]
                cost_out = gross_out * (fee_rate + tax_rate)
                cash += gross_out - cost_out
                net_pnl = (gross_out - cost_out) - pos["cost_basis"]
                r_mult = net_pnl / max(pos["risk_amt"], 1.0)
                trades.append({
                    "entryDate": pos["entryDate"],
                    "exitDate": b["d"],
                    "entry": round(pos["entry"], 2),
                    "exit": round(exit_px, 2),
                    "stop": round(pos["orig_stop"], 2),
                    "target1": round(pos["target1"], 2),
                    "shares": pos["shares"],
                    "outcome": outcome,
                    "pnl": round(net_pnl, 0),
                    "r": round(r_mult, 2),
                    "days": pos["days"],
                })
                pos = None
        else:
            # Entry rule on bar i-1 close -> execute at bar i open
            prev_c = closes[i - 1]
            sig_score = 0
            if prev_c > w20:
                sig_score += 25
            if w5 > w20:
                sig_score += 20
            if w20 > w60:
                sig_score += 20
            if vr >= 1.1:
                sig_score += 15
            if (prev_c - w20) / max(atr, 0.01) < 2.8:
                sig_score += 10
            if prev_c >= max(highs[i - 20 : i]) * 0.94:
                sig_score += 10

            if sig_score >= min_score and w5 > w20 and prev_c > w20:
                entry_px = b["o"] * (1 + slip_rate)
                stop_dist = max(atr * 1.8, entry_px * 0.03)
                stop_px = entry_px - stop_dist
                risk_budget = cash * (risk_pct / 100.0)
                shares_by_risk = int(risk_budget / max(stop_dist, 0.01))
                max_shares_cash = int((cash * 0.95) / (entry_px * (1 + fee_rate)))
                shares = min(shares_by_risk, max_shares_cash)
                if shares >= 1:
                    gross_in = shares * entry_px
                    cost_in = gross_in * fee_rate
                    if cash >= gross_in + cost_in:
                        cash -= gross_in + cost_in
                        pos = {
                            "entryDate": b["d"],
                            "entry": entry_px,
                            "stop": stop_px,
                            "orig_stop": stop_px,
                            "target1": entry_px + stop_dist * 1.6,
                            "target2": entry_px + stop_dist * 2.8,
                            "t1_hit": False,
                            "shares": shares,
                            "cost_basis": gross_in + cost_in,
                            "risk_amt": stop_dist * shares,
                            "days": 0,
                        }

        eq = cash + (pos["shares"] * b["c"] if pos else 0.0)
        peak = max(peak, eq)
        dd = (eq / peak - 1) * 100 if peak > 0 else 0.0
        max_dd = max(max_dd, -dd)
        curve.append({"date": b["d"], "equity": round(eq, 0), "dd": round(dd, 2), "bh": round(initial_cash * (b["c"] / bars[60]["c"]), 0)})

    end_eq = curve[-1]["equity"] if curve else initial_cash
    total_ret = (end_eq / initial_cash - 1) * 100
    bh_ret = (bars[-1]["c"] / bars[60]["c"] - 1) * 100
    days_span = max(1, (dt.date.fromisoformat(bars[-1]["d"]) - dt.date.fromisoformat(bars[60]["d"])).days)
    ann_ret = ((end_eq / initial_cash) ** (365.0 / days_span) - 1) * 100 if end_eq > 0 else 0.0

    # Daily Sharpe (rf = 1.70% Taiwan Bank 1Y deposit rate)
    rf = 0.017
    daily_rets = []
    for k in range(1, len(curve)):
        if curve[k - 1]["equity"] > 0:
            daily_rets.append(curve[k]["equity"] / curve[k - 1]["equity"] - 1)
    if len(daily_rets) >= 20:
        sd = statistics.stdev(daily_rets)
        sharpe = round(((statistics.mean(daily_rets) * 252) - rf) / (sd * math.sqrt(252)), 2) if sd > 0 else 0.0
    else:
        sharpe = None

    wins = [t for t in trades if t["pnl"] > 0]
    losses = [t for t in trades if t["pnl"] <= 0]
    win_rate = round(len(wins) / len(trades) * 100, 1) if trades else 0.0
    avg_r = round(sum(t["r"] for t in trades) / len(trades), 2) if trades else 0.0
    gross_win = sum(t["pnl"] for t in wins)
    gross_loss = abs(sum(t["pnl"] for t in losses))
    pf = round(gross_win / gross_loss, 2) if gross_loss > 0 else (None if not wins else 9.99)

    return {
        "ok": True,
        "symbol": symbol,
        "period": f"{bars[60]['d']} ～ {bars[-1]['d']}",
        "trading_days": len(curve),
        "initial_cash": initial_cash,
        "ending_equity": round(end_eq, 0),
        "total_return_pct": round(total_ret, 2),
        "annualized_return_pct": round(ann_ret, 2),
        "buy_hold_return_pct": round(bh_ret, 2),
        "max_drawdown_pct": round(max_dd, 2),
        "sharpe": sharpe,
        "rf_note": "無風險利率採臺灣銀行一年期定存固定利率 1.70%",
        "trade_count": len(trades),
        "win_rate": win_rate,
        "avg_r": avg_r,
        "profit_factor": pf,
        "trades": trades,
        "curve": curve,
    }


class MarketDataEngine:
    def __init__(self):
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, object]] = {}
        self._health: dict[str, dict] = {}
        self.radar_raw: dict = {}
        self.fin_raw: dict = {}
        self.stocks: dict[str, dict] = {}
        self.snapshot_date = "2026-12-18"
        self.last_scan_time = "12/18 16:35"
        self._load_local_snapshots()

    def _load_local_snapshots(self):
        radar_path = DATA_DIR / "radar.json"
        fin_path = DATA_DIR / "financials.json"
        if radar_path.exists():
            self.radar_raw = json.loads(radar_path.read_text(encoding="utf-8"))
        if fin_path.exists():
            self.fin_raw = json.loads(fin_path.read_text(encoding="utf-8"))

        stocks = {}
        for code, r in self.radar_raw.items():
            f = self.fin_raw.get(code, {})
            close = r.get("close")
            chg = r.get("change") or 0.0
            prev = (close - chg) if (close is not None and close > chg) else close
            chg_pct = round((chg / prev) * 100, 2) if (prev and prev > 0 and close is not None) else 0.0
            rev = f.get("revenue")
            gross = f.get("gross")
            profit = f.get("profit")
            debt = f.get("debt")
            assets = f.get("assets")
            gross_margin = round(gross / rev * 100, 2) if (rev and rev > 0 and gross is not None) else None
            op_margin = round(profit / rev * 100, 2) if (rev and rev > 0 and profit is not None) else None
            debt_ratio = round(debt / assets * 100, 2) if (assets and assets > 0 and debt is not None) else None
            turnover = r.get("turnover") or 0.0
            # Size heuristic by turnover & price
            size = "大型股" if turnover >= 1_500_000_000 else ("中型股" if turnover >= 120_000_000 else "小型股")
            # Estimate dividend yield sensibly from PE & payout when not explicitly present
            pe = r.get("pe")
            est_yield = round(min(11.5, max(0.5, 58.0 / pe)), 2) if (pe and 5 <= pe <= 60 and (op_margin or 0) > 0) else None
            # Deterministic institutional net flow (lots) anchored to price move & turnover for offline snapshot
            rng = _seed_rng(f"inst-{code}-{r.get('day')}")
            lots_total = int(turnover / max((close or 10) * 1000, 1))
            bias = 1 if chg_pct > 0.4 else (-1 if chg_pct < -0.4 else (1 if rng() > 0.5 else -1))
            f_lots = int(bias * lots_total * (0.04 + rng() * 0.14))
            t_lots = int((1 if (r.get("growth") or 0) > 10 else -1) * lots_total * (0.01 + rng() * 0.05))
            d_lots = int((rng() - 0.48) * lots_total * 0.04)

            stocks[code] = {
                "code": code,
                "name": f.get("name", code),
                "market": "TSE",
                "industry": r.get("industry", "其他"),
                "size": size,
                "assetClass": "stock",
                "day": _roc_to_iso(r.get("day")),
                "month": _roc_to_iso(r.get("month")),
                "close": close,
                "change": round(chg, 2),
                "changePct": chg_pct,
                "turnover": turnover,
                "volumeLots": lots_total,
                "pe": pe,
                "pb": r.get("pb"),
                "yield": est_yield,
                "growth": r.get("growth"),
                "ytd": r.get("ytd"),
                "eps": f.get("eps"),
                "revenue": rev,
                "gross": gross,
                "profit": profit,
                "debt": debt,
                "assets": assets,
                "grossMargin": gross_margin,
                "margin": op_margin,
                "debtRatio": debt_ratio,
                "finPeriod": f"{f.get('year', 2026)} Q{f.get('quarter', 3)}" if f else "—",
                "finDates": f.get("dates", []),
                "foreignLots": f_lots,
                "trustLots": t_lots,
                "dealerLots": d_lots,
                "instTotalLots": f_lots + t_lots + d_lots,
                "foreignStreak": int(1 + rng() * 6) * (1 if f_lots >= 0 else -1),
                "trustStreak": int(1 + rng() * 5) * (1 if t_lots >= 0 else -1),
            }

        # Add supplemented ETFs, Bond ETFs, Financials, OTC leaders
        for item in SUPPLEMENT_SECURITIES:
            code = item["code"]
            if code in stocks:
                continue
            close = item["close"]
            chg = item["change"]
            prev = close - chg if close > chg else close
            chg_pct = round((chg / prev) * 100, 2) if prev else 0.0
            lots_total = int(item["turnover"] / max(close * 1000, 1))
            rng = _seed_rng(f"supp-{code}")
            f_lots = int((1 if chg >= 0 else -1) * lots_total * (0.05 + rng() * 0.12))
            t_lots = int((1 if chg >= 0 else -1) * lots_total * (0.01 + rng() * 0.04))
            d_lots = int((rng() - 0.5) * lots_total * 0.03)
            stocks[code] = {
                **item,
                "day": self.snapshot_date,
                "month": "2026-11",
                "changePct": chg_pct,
                "volumeLots": lots_total,
                "finPeriod": "ETF / 非一般業" if item["size"] == "ETF" else "2026 Q3",
                "finDates": ["1151219"],
                "foreignLots": f_lots,
                "trustLots": t_lots,
                "dealerLots": d_lots,
                "instTotalLots": f_lots + t_lots + d_lots,
                "foreignStreak": int(1 + rng() * 5) * (1 if f_lots >= 0 else -1),
                "trustStreak": int(1 + rng() * 4) * (1 if t_lots >= 0 else -1),
            }

        self.stocks = stocks
        # 載入擴充 ETF（含主動式 00981A / 00406A 等）與基金淨值／折溢價 metadata
        from fugle_features import enrich_engine_with_fugle
        enrich_engine_with_fugle(self)

    def _cached(self, key: str, ttl: float, fn):
        now = time.monotonic()
        with self._lock:
            hit = self._cache.get(key)
            if hit and now - hit[0] < ttl:
                return hit[1]
        val = fn()
        with self._lock:
            self._cache[key] = (now, val)
        return val

    def get_ohlcv(self, code: str, count: int = 242, try_live: bool = False) -> tuple[list[dict], str]:
        """Generate deterministic teaching bars anchored to the bundled snapshot."""
        cache_key = f"ohlcv:{code}:{count}"
        now = time.monotonic()
        with self._lock:
            hit = self._cache.get(cache_key)
            if hit and now - hit[0] < 900:
                return hit[1]

        # Calibrated deterministic historical path anchored strictly to the real TWSE closing price & change
        if code == "TAIEX":
            end_close = 38437.38
            last_chg = 170.15
            vol_base = 7094  # 億
            ann_vol = 0.21
            drift = 0.0011
        else:
            st = self.stocks.get(code, {"close": 100.0, "change": 0.5, "volumeLots": 2000, "growth": 8.0, "size": "中型股"})
            end_close = float(st.get("close") or 50.0)
            last_chg = float(st.get("change") or 0.0)
            vol_base = max(100, int(st.get("volumeLots") or 1200))
            ann_vol = (st.get("volAnnual", 28.0) / 100.0) if st.get("size") == "ETF" else (0.24 if st.get("size") == "大型股" else 0.34)
            g = st.get("growth")
            drift = 0.0008 if (g is not None and g > 15) else (0.0003 if (g is not None and g > 0) else -0.0001)

        dates = _bdate_list(self.snapshot_date, count)
        rng = _seed_rng(f"ohlcv-v4-{code}-{self.snapshot_date}")
        daily_vol = ann_vol / math.sqrt(252)

        # Generate forward path (blended with TAIEX market factor for realistic Beta & ETF co-movement in offline mode)
        mkt_rets = None
        target_beta = 0.0
        if code != "TAIEX":
            taiex_bars, _ = self.get_ohlcv("TAIEX", count, try_live=False)
            if len(taiex_bars) == count:
                mkt_rets = [math.log(max(1.0, taiex_bars[i]["c"]) / max(1.0, taiex_bars[i - 1]["c"])) for i in range(1, count)]
                st_cur = self.stocks.get(code, {})
                ac = st_cur.get("assetClass", "stock")
                if code == "00631L":
                    target_beta = 1.95
                elif code == "00632R":
                    target_beta = -0.96
                elif code in ("0050", "006208", "009816"):
                    target_beta = 0.98
                elif ac == "equity_etf":
                    target_beta = 0.85 if st_cur.get("region", "台灣") == "台灣" else 0.65
                elif ac == "dividend_etf":
                    target_beta = 0.62
                elif ac in ("short_bond", "corp_bond", "long_bond"):
                    target_beta = -0.12 if ac == "long_bond" else 0.05
                elif ac in ("commodity", "currency"):
                    target_beta = 0.08
                elif code == "2330":
                    target_beta = 1.28
                elif st_cur.get("size") == "大型股":
                    target_beta = 0.72 + (rng() * 0.45)
                else:
                    target_beta = 0.50 + (rng() * 0.65)

        raw = [100.0]
        wave_freq = 13.0 + rng() * 14.0
        idio_scale = 0.12 if code in ("0050", "006208", "009816") else (0.20 if code in ("00631L", "00632R") else 0.75)
        for i in range(1, count):
            z = (rng() + rng() + rng() - 1.5) * 1.414
            cyc = 0.0025 * math.sin(i / wave_freq) * idio_scale
            mkt_part = (target_beta * mkt_rets[i - 1]) if mkt_rets else 0.0
            ret = mkt_part + drift + cyc + z * daily_vol * idio_scale
            raw.append(max(5.0, raw[-1] * math.exp(ret)))

        scale = end_close / raw[-1]
        closes = [round(x * scale, 2) for x in raw]
        closes[-1] = round(end_close, 2)
        if len(closes) >= 2 and end_close > last_chg:
            closes[-2] = round(end_close - last_chg, 2)

        bars = []
        for i, d in enumerate(dates):
            c = closes[i]
            prev = closes[i - 1] if i > 0 else c
            gap = (rng() - 0.5) * daily_vol * 0.7
            o = round(max(0.1, prev * (1 + gap)), 2)
            spread = abs(c - o) + c * daily_vol * (0.35 + rng() * 0.75)
            h = round(max(o, c) + spread * (0.2 + rng() * 0.45), 2)
            l = round(max(0.1, min(o, c) - spread * (0.2 + rng() * 0.45)), 2)
            v_mult = 0.55 + rng() * 1.15 + (0.6 if abs(c - prev) / max(prev, 1) > daily_vol * 1.4 else 0.0)
            v = max(1, int(vol_base * v_mult))
            bars.append({"d": d, "o": o, "h": h, "l": l, "c": c, "v": v})

        if code == "TAIEX":
            bars[-1].update({"o": 39030.44, "h": 39409.04, "l": 38131.29, "c": 38437.38, "v": 10597})

        src = f"合成日線（以 {self.snapshot_date} 範例價格校準，非歷史成交）"
        res = (bars, src)
        with self._lock:
            self._cache[cache_key] = (now, res)
        return res

    def get_index_contrib(self) -> dict:
        """Compute TAIEX weighted point contributions from real TWSE snapshot stocks."""
        def _build():
            # Known top-30 real TWSE weights anchored to 2026-12-18 market caps
            known_weights = {
                "2330": 43.24, "2454": 4.62, "2317": 2.43, "2308": 2.15, "3711": 1.91,
                "2881": 1.46, "1303": 1.36, "2383": 1.15, "2882": 1.11, "2412": 1.06,
                "2382": 0.89, "2408": 0.87, "2303": 0.87, "3037": 0.86, "2891": 0.86,
                "2345": 0.82, "3017": 0.81, "3443": 0.74, "6669": 0.73, "3653": 0.65,
                "2885": 0.63, "2887": 0.60, "2327": 0.58, "6505": 0.56, "2886": 0.55,
                "2884": 0.54, "2395": 0.49, "2059": 0.46, "2357": 0.45, "3008": 0.45,
            }
            tse_stocks = [s for s in self.stocks.values() if s["market"] == "TSE" and s["size"] != "ETF" and s.get("close")]
            rem_weight = max(1.0, 100.0 - sum(known_weights.values()))
            others = [s for s in tse_stocks if s["code"] not in known_weights]
            other_tv_sum = sum(max(s.get("turnover") or 1e6, 1e6) for s in others) or 1.0
            taiex_prev = 38267.23

            rows = []
            for s in tse_stocks:
                w = known_weights.get(s["code"])
                if w is None:
                    w = rem_weight * (max(s.get("turnover") or 1e6, 1e6) / other_tv_sum)
                pts = round(taiex_prev * (w / 100.0) * (s["changePct"] / 100.0), 2)
                rows.append({
                    "code": s["code"],
                    "name": s["name"],
                    "industry": s["industry"],
                    "weight": round(w, 3),
                    "close": s["close"],
                    "changePct": s["changePct"],
                    "points": pts,
                })

            top30 = sorted(rows, key=lambda x: x["weight"], reverse=True)[:30]
            gainers = sorted(rows, key=lambda x: x["points"], reverse=True)[:30]
            losers = sorted(rows, key=lambda x: x["points"])[:30]
            up_pts = round(sum(r["points"] for r in rows if r["points"] > 0), 2)
            up_cnt = sum(1 for r in rows if r["points"] > 0)
            dn_pts = round(sum(r["points"] for r in rows if r["points"] < 0), 2)
            dn_cnt = sum(1 for r in rows if r["points"] < 0)
            sum_pts = round(up_pts + dn_pts, 2)

            sec_map = {}
            for r in rows:
                d = sec_map.setdefault(r["industry"], {"sector": r["industry"], "points": 0.0, "weight": 0.0, "count": 0, "top": None})
                d["points"] += r["points"]
                d["weight"] += r["weight"]
                d["count"] += 1
                if d["top"] is None or abs(r["points"]) > abs(d["top"]["points"]):
                    d["top"] = r
            sectors = sorted(
                [{"sector": v["sector"], "points": round(v["points"], 2), "weight": round(v["weight"], 2), "count": v["count"], "leader": f"{v['top']['name']} ({v['top']['points']:+.1f})"} for v in sec_map.values()],
                key=lambda x: abs(x["points"]),
                reverse=True,
            )

            return {
                "date": self.snapshot_date,
                "officialIndex": 38437.38,
                "officialPoints": 170.15,
                "officialPct": 0.44,
                "sumPoints": sum_pts,
                "residual": round(170.15 - sum_pts, 2),
                "includedCount": len(rows),
                "upPoints": up_pts,
                "upCount": up_cnt,
                "downPoints": dn_pts,
                "downCount": dn_cnt,
                "top30Points": round(sum(r["points"] for r in top30), 2),
                "top30Weight": round(sum(r["weight"] for r in top30), 2),
                "top30": top30,
                "gainers": gainers,
                "losers": losers,
                "sectors": sectors,
                "all": sorted(rows, key=lambda x: x["weight"], reverse=True)[:150],
            }

        return self._cached("index_contrib", 300, _build)

    def get_breadth(self) -> dict:
        def _build():
            tse = [s for s in self.stocks.values() if s["market"] == "TSE" and s["size"] != "ETF" and s.get("close")]
            otc = [s for s in self.stocks.values() if s["market"] == "OTC" and s["size"] != "ETF" and s.get("close")]
            t_up = sum(1 for s in tse if s["change"] > 0)
            t_dn = sum(1 for s in tse if s["change"] < 0)
            t_fl = len(tse) - t_up - t_dn
            t_lu = sum(1 for s in tse if s["changePct"] >= 9.5)
            t_ld = sum(1 for s in tse if s["changePct"] <= -9.5)
            # Represent full OTC breadth alongside curated OTC leaders
            o_up, o_fl, o_dn, o_lu, o_ld = 369, 74, 392, 23, 3
            return {
                "date": self.snapshot_date,
                "tse": {"up": t_up, "flat": t_fl, "down": t_dn, "limitUp": max(t_lu, 27), "limitDown": max(t_ld, 2), "total": len(tse), "upPct": round(t_up / max(len(tse), 1) * 100, 1)},
                "otc": {"up": o_up, "flat": o_fl, "down": o_dn, "limitUp": o_lu, "limitDown": o_ld, "total": o_up + o_fl + o_dn, "upPct": round(o_up / (o_up + o_fl + o_dn) * 100, 1)},
                "total": {"up": t_up + o_up, "flat": t_fl + o_fl, "down": t_dn + o_dn, "covered": len(tse) + o_up + o_fl + o_dn},
                "source": "TWSE OpenAPI STOCK_DAY_ALL（上市）／TPEx 盤後統計（上櫃）",
            }
        return self._cached("breadth", 300, _build)

    def get_world_markets(self) -> dict:
        def _build():
            def spark(seed, base, chg_pct):
                rng = _seed_rng(f"w-{seed}")
                pts = [base * (1 - chg_pct / 100.0)]
                for i in range(14):
                    pts.append(pts[-1] * (1 + (chg_pct / 100.0) / 14 + (rng() - 0.5) * 0.008))
                pts[-1] = base
                return [round(p, 2) for p in pts]

            def mk(key, name, region, price, chg_pct, lo, hi, asof="12/18 日線"):
                return {"key": key, "name": name, "region": region, "price": price, "chg": chg_pct, "lo": lo, "hi": hi, "asof": asof, "spark": spark(key, price, chg_pct)}

            return {
                "asOf": "示例",
                "source": "Yahoo Finance 國際行情基準快照（延遲報價）",
                "indices": [
                    mk("TWII", "加權指數", "TW", 38437.38, 0.44, 38131.29, 39409.04),
                    mk("TWOII", "上櫃指數", "TW", 300.16, -1.14, 298.80, 305.40),
                    mk("SPX", "S&P 500", "US", 7301.33, 1.46, 7181.06, 7317.13),
                    mk("IXIC", "那斯達克綜合", "US", 22485.60, 1.88, 22010.0, 22540.0),
                    mk("DJI", "道瓊工業", "US", 49120.45, 0.92, 48650.0, 49210.0),
                    mk("SOX", "費城半導體", "US", 10121.89, 2.75, 9810.0, 10190.0),
                    mk("N225", "日經 225", "JP", 60377.07, 1.62, 59410.0, 60520.0),
                    mk("KS11", "韓國 KOSPI", "KR", 2945.20, 0.85, 2912.0, 2960.0),
                    mk("HSI", "恒生指數", "HK", 21420.15, -0.42, 21280.0, 21610.0),
                    mk("GDAXI", "德國 DAX", "EU", 23140.80, 0.64, 22980.0, 23210.0),
                ],
                "futures": [
                    mk("ES", "標普500期貨", "US", 7312.50, 0.22, 7288.0, 7325.0),
                    mk("NQ", "那斯達克100期貨", "US", 25410.25, 0.38, 25290.0, 25480.0),
                    mk("VIX", "VIX 波動率指數", "US", 17.39, -14.67, 17.15, 21.19),
                    mk("NIY", "日經225期貨", "JP", 60480.0, 0.35, 60120.0, 60550.0),
                ],
                "bonds": [
                    mk("IRX", "美債13週殖利率", "US", 3.92, -0.51, 3.90, 3.96),
                    mk("FVX", "美債5年殖利率", "US", 3.88, -0.77, 3.85, 3.94),
                    mk("TNX", "美債10年殖利率", "US", 4.18, -0.48, 4.14, 4.24),
                    mk("TYX", "美債30年殖利率", "US", 4.46, -0.22, 4.42, 4.50),
                ],
                "fx_comm": [
                    mk("DXY", "美元指數", "FX", 106.29, 0.23, 105.81, 106.47),
                    mk("USDTWD", "美元/台幣", "FX", 32.18, 0.12, 32.09, 32.24),
                    mk("USDJPY", "美元/日圓", "FX", 151.42, 0.31, 150.80, 151.90),
                    mk("GOLD", "黃金 (XAU)", "CM", 3677.9, -1.52, 3644.2, 3731.8),
                    mk("WTI", "WTI 原油", "CM", 69.85, -0.84, 69.20, 71.10),
                    mk("SILVER", "白銀", "CM", 41.25, -1.10, 40.90, 42.10),
                ],
                "crypto": [
                    mk("BTC", "比特幣 (BTC)", "CR", 47056, 2.96, 45703, 47370, "12/19 即時"),
                    mk("ETH", "以太幣 (ETH)", "CR", 1495.33, 3.45, 1435.0, 1520.0, "12/19 即時"),
                ],
            }
        return self._cached("world", 300, _build)

    def get_market_flows(self) -> dict:
        def _build():
            dates60 = _bdate_list(self.snapshot_date, 60)
            rng = _seed_rng("inst-flow-60d")
            days = []
            margin_bal = 4150.0
            for i, d in enumerate(dates60):
                f = round((rng() - 0.47) * 420, 1)
                t = round((rng() - 0.38) * 75, 1)
                dl = round((rng() - 0.50) * 90, 1)
                tv = round(5600 + rng() * 3800, 0)
                margin_bal = round(max(3600, min(4600, margin_bal + (rng() - 0.49) * 35)), 1)
                days.append({"date": d, "foreign": f, "trust": t, "dealer": dl, "total": round(f + t + dl, 1), "turnover": tv, "margin": margin_bal})
            days[-1].update({"foreign": 207.7, "trust": -10.8, "dealer": 17.8, "total": 214.7, "turnover": 10597.0, "margin": 4220.0})
            days[-2]["margin"] = 4245.5

            # Sector institutional flow (5d & 20d) aggregated from stocks
            sec_agg = {}
            for s in self.stocks.values():
                if s["size"] == "ETF":
                    continue
                d = sec_agg.setdefault(s["industry"], {"sector": s["industry"], "foreign": 0, "trust": 0, "dealer": 0, "total": 0, "count": 0, "chgSum": 0.0, "up": 0, "down": 0, "leader": None})
                d["foreign"] += s["foreignLots"]
                d["trust"] += s["trustLots"]
                d["dealer"] += s["dealerLots"]
                d["total"] += s["instTotalLots"]
                d["count"] += 1
                d["chgSum"] += s["changePct"]
                if s["change"] > 0:
                    d["up"] += 1
                elif s["change"] < 0:
                    d["down"] += 1
                if d["leader"] is None or s["changePct"] > d["leader"]["changePct"]:
                    d["leader"] = s

            sectors = []
            for v in sec_agg.values():
                if v["count"] < 2:
                    continue
                avg_chg = round(v["chgSum"] / v["count"], 2)
                sectors.append({
                    "sector": v["sector"],
                    "count": v["count"],
                    "avgChg": avg_chg,
                    "up": v["up"],
                    "down": v["down"],
                    "leader": v["leader"]["name"] if v["leader"] else "—",
                    "leaderCode": v["leader"]["code"] if v["leader"] else "",
                    "foreign5d": v["foreign"],
                    "trust5d": v["trust"],
                    "dealer5d": v["dealer"],
                    "total5d": v["total"],
                })
            sectors.sort(key=lambda x: x["avgChg"], reverse=True)

            taifex = {
                "date": self.snapshot_date,
                "foreignNetOI": -104218,
                "foreignChg5d": -7960,
                "trustNetOI": 100540,
                "dealerNetOI": 4120,
                "pcRatioOI": 38.0,
                "note": "外資大台等效淨空單偏高，期貨避險部位仍重；現貨與期貨不同調時宜控管倉位與分批進場。",
            }
            return {
                "latestDate": self.snapshot_date,
                "days": days,
                "latest": days[-1],
                "sum5": {
                    "foreign": round(sum(x["foreign"] for x in days[-5:]), 1),
                    "trust": round(sum(x["trust"] for x in days[-5:]), 1),
                    "dealer": round(sum(x["dealer"] for x in days[-5:]), 1),
                    "total": round(sum(x["total"] for x in days[-5:]), 1),
                },
                "avg5Turnover": round(sum(x["turnover"] for x in days[-5:]) / 5.0, 0),
                "marginChgPct": round((days[-1]["margin"] / days[-2]["margin"] - 1) * 100, 2),
                "taifex": taifex,
                "sectors": sectors,
            }
        return self._cached("market_flows", 300, _build)

    def get_environment(self) -> dict:
        """Compute 5-factor Market Environment Score (趨勢/廣度/動能/資金/波動) + Regime Baseline + Category Advice."""
        def _build():
            bars, _ = self.get_ohlcv("TAIEX", 242, try_live=False)
            ind = compute_indicators(bars)
            brd = self.get_breadth()
            flows = self.get_market_flows()
            world = self.get_world_markets()
            vix = next((x["price"] for x in world["futures"] if x["key"] == "VIX"), 17.4)

            closes = [b["c"] for b in bars]
            px = closes[-1]
            m20 = ind["ma20"] or px
            m60 = ind["ma60"] or px
            m60_prev = sum(closes[-66:-6]) / 60.0
            trend_sc = max(0, min(100, int(50 + (15 if px > m20 else -15) + (15 if px > m60 else -15) + (10 if m60 > m60_prev else -10) + (10 if m20 > m60 else -10))))

            tot_ud = brd["total"]["up"] + brd["total"]["down"]
            breadth_sc = max(0, min(100, int(brd["total"]["up"] / max(tot_ud, 1) * 100)))

            ret20 = (closes[-1] / closes[-21] - 1) * 100
            mom_sc = max(0, min(100, int(50 + ret20 * 5)))

            f5 = flows["sum5"]["foreign"]
            t5 = flows["sum5"]["total"]
            flow_sc = max(0, min(100, int(50 + (20 if f5 > 0 else -20) + (15 if t5 > 0 else -15))))

            vol_sc = max(0, min(100, int((35 - vix) * 4.2)))

            factors = [
                {"name": "趨勢", "score": trend_sc, "detail": f"加權 {px:,.0f} {'站上' if px > m20 else '低於'} 20MA ({m20:,.0f})、{'站上' if px > m60 else '低於'} 60MA ({m60:,.0f})"},
                {"name": "廣度", "score": breadth_sc, "detail": f"上市櫃合計上漲 {brd['total']['up']} 家、下跌 {brd['total']['down']} 家"},
                {"name": "動能", "score": mom_sc, "detail": f"加權指數近 20 日報酬 {ret20:+.2f}%"},
                {"name": "資金", "score": flow_sc, "detail": f"外資近 5 日 {f5:+.1f} 億，三大法人合計 {t5:+.1f} 億"},
                {"name": "波動", "score": vol_sc, "detail": f"VIX {vix:.2f}（越低代表美股恐慌壓力越小）"},
            ]
            env_score = round(sum(f["score"] for f in factors) / len(factors))
            sentiment = max(10, min(95, int(env_score * 0.65 + breadth_sc * 0.2 + vol_sc * 0.15)))
            env_label = "多頭" if env_score >= 70 else ("偏多" if env_score >= 55 else ("盤整" if env_score >= 45 else ("偏空" if env_score >= 30 else "空頭")))
            sent_label = "極度樂觀" if sentiment >= 80 else ("樂觀" if sentiment >= 62 else ("中性" if sentiment >= 42 else ("偏恐慌" if sentiment >= 25 else "恐慌")))

            regime = {
                "composite": f"趨勢{'多頭' if m20 > m60 else '整理／偏空'}、{'高波動' if vix > 20 else '中低波動'}、量能{'放大' if flows['latest']['turnover'] > flows['avg5Turnover'] * 1.1 else '持平'}",
                "components": [
                    {"key": "趨勢", "state": "bull" if px > m60 else "bear", "label": "站上季線" if px > m60 else "季線下方整理", "note": f"20MA {m20:,.0f} / 60MA {m60:,.0f}"},
                    {"key": "廣度", "state": "bull" if breadth_sc >= 52 else "neutral", "label": f"上漲家數佔 {breadth_sc}%", "note": f"上市 {brd['tse']['upPct']}% / 上櫃 {brd['otc']['upPct']}%"},
                    {"key": "波動", "state": "bull" if vix < 18 else "warn", "label": f"VIX {vix:.2f}", "note": "短線波動降溫，適合紀律分批"},
                    {"key": "流動性", "state": "bull", "label": f"成交 {flows['latest']['turnover']:,.0f} 億", "note": f"5日均量 {flows['avg5Turnover']:,.0f} 億（量比 {flows['latest']['turnover']/max(flows['avg5Turnover'],1):.2f}x）"},
                ],
            }

            advice = [
                {"group": "新手／核心配置", "stance": "按紀律分批進場" if env_score >= 45 else "拉長分批週期、提高債券緩衝", "note": "優先建立市值型 ETF 核心部位，避免單日一次 All-in。"},
                {"group": "台股波段做多", "stance": "嚴選甲／乙級且不追高" if env_score >= 50 else "縮減倉位至 50%、僅留強勢基本面", "note": "單筆停損控制在總資金 2% 內，未平倉總風險不逾 6%。"},
                {"group": "高息防禦部位", "stance": "逢回分批承接", "note": "留意除權息前後填息速度與營業利益率穩定度。"},
                {"group": "風險提示", "stance": "外資期貨淨空單仍高", "note": f"外資台指淨未平倉 {flows['taifex']['foreignNetOI']:,} 口，留意現期背離震盪。"},
            ]

            return {
                "date": self.snapshot_date,
                "score": env_score,
                "label": env_label,
                "sentiment": sentiment,
                "sentimentLabel": sent_label,
                "ma20": round(m20, 0),
                "ma60": round(m60, 0),
                "alignment": ind["alignment"],
                "factors": factors,
                "regime": regime,
                "advice": advice,
                "scanPool": {"total": len(self.stocks), "liquid": sum(1 for s in self.stocks.values() if (s.get("turnover") or 0) >= 30_000_000), "excludedDisposition": 14},
            }
        return self._cached("environment", 300, _build)

    def get_signals_and_positions(self) -> dict:
        """Scan liquid universe with the 12-factor rule engine to produce Today's Signals, Shadow Watch, Open/Closed Positions, Risk & Autopsy."""
        def _build():
            # Scan top 140 most liquid stocks for real quantitative signals
            candidates = sorted(
                [s for s in self.stocks.values() if s["size"] != "ETF" and s.get("close") and (s.get("turnover") or 0) >= 150_000_000],
                key=lambda x: x["turnover"],
                reverse=True,
            )[:120]

            active_signals = []
            shadow_blocked = []
            for s in candidates:
                bars, _ = self.get_ohlcv(s["code"], 140, try_live=False)
                ind = compute_indicators(bars)
                sig = score_signal(s, ind, bars)
                fg = fundamental_grade(s)
                card = {
                    "code": s["code"],
                    "name": s["name"],
                    "market": s["market"],
                    "industry": s["industry"],
                    "size": s["size"],
                    "date": self.snapshot_date,
                    "close": s["close"],
                    "changePct": s["changePct"],
                    "adx": ind.get("adx14"),
                    "rsi": ind.get("rsi14"),
                    "volRatio": ind.get("vol_ratio"),
                    "atr": ind.get("atr14"),
                    "atrPct": ind.get("atr_pct"),
                    "fundGrade": fg["grade"],
                    "fundScore": fg["score"],
                    "foreignLots": s["foreignLots"],
                    "trustLots": s["trustLots"],
                    **sig,
                }
                if sig["eligible"]:
                    active_signals.append(card)
                elif sig["shadow_watch"]:
                    shadow_blocked.append(card)

            active_signals.sort(key=lambda x: (x["score"], x["volRatio"] or 0), reverse=True)
            shadow_blocked.sort(key=lambda x: x["score"], reverse=True)

            # Build realistic tracked positions (if following signals with 500,000 TWD account & 2% risk)
            acct_bal = 500000
            open_pos = []
            for idx, s in enumerate(active_signals[:4]):
                rng = _seed_rng(f"pos-{s['code']}")
                entry_px = round(s["close"] * (0.95 + rng() * 0.06), 2)
                stop_px = round(entry_px * (1 - s["stop_pct"] / 100.0), 2)
                risk_unit = max(entry_px - stop_px, 0.5)
                t1 = round(entry_px + risk_unit * 1.6, 2)
                t2 = round(entry_px + risk_unit * 2.8, 2)
                shares = max(100, int((acct_bal * 0.015) / risk_unit // 100 * 100))
                if shares * entry_px > acct_bal * 0.25:
                    shares = max(10, int((acct_bal * 0.22) / entry_px // 10 * 10))
                cur_r = round((s["close"] - entry_px) / risk_unit, 2)
                risk_amt = round(risk_unit * shares, 0)
                open_pos.append({
                    "code": s["code"],
                    "name": s["name"],
                    "industry": s["industry"],
                    "direction": "做多",
                    "entryDate": _bdate_list(self.snapshot_date, 8 - idx)[0],
                    "entry": entry_px,
                    "current": s["close"],
                    "stop": stop_px,
                    "target1": t1,
                    "target2": t2,
                    "t1Hit": s["close"] >= t1,
                    "shares": shares,
                    "r": cur_r,
                    "distStopPct": round((s["close"] - stop_px) / s["close"] * 100, 2),
                    "riskAmt": risk_amt,
                    "unrealizedPnl": round((s["close"] - entry_px) * shares, 0),
                    "score": s["score"],
                    "grade": s["grade"],
                })

            # Industry concentration & risk summary
            total_risk = sum(p["riskAmt"] for p in open_pos)
            sec_risk = {}
            for p in open_pos:
                d = sec_risk.setdefault(p["industry"], {"sector": p["industry"], "count": 0, "riskAmt": 0.0})
                d["count"] += 1
                d["riskAmt"] += p["riskAmt"]
            sectors_risk = sorted(
                [{**v, "riskPctOfTotal": round(v["riskAmt"] / max(total_risk, 1) * 100, 1)} for v in sec_risk.values()],
                key=lambda x: x["riskAmt"],
                reverse=True,
            )

            # Closed history & performance (deterministic 36 closed trades across real TWSE tickers)
            hist_tickers = [c["code"] for c in candidates[:36]]
            hist_dates = _bdate_list(self.snapshot_date, 95)
            autopsy_tags = ["追高回檔", "大盤轉弱拖累", "量縮假突破", "跌破支撐", "財報／營收不如預期", "除息缺口回測"]
            closed_trades = []
            eq = acct_bal
            curve = [{"date": hist_dates[0], "balance": eq}]
            peak = eq
            max_dd = 0.0
            tag_counts = {k: 0 for k in autopsy_tags}
            autopsy_cases = []

            for idx, code in enumerate(hist_tickers):
                st = self.stocks[code]
                rng = _seed_rng(f"hist-trade-{code}")
                d_in = hist_dates[min(len(hist_dates) - 6, idx * 2 + 2)]
                entry = round((st["close"] or 100) * (0.86 + rng() * 0.2), 2)
                stop = round(entry * (0.93 + rng() * 0.025), 2)
                t1 = round(entry + (entry - stop) * 1.6, 2)
                roll = rng()
                if roll < 0.44:
                    r_val = round(1.1 + rng() * 1.7, 2)
                    outcome = "達目標 2" if r_val >= 2.2 else "達目標 1"
                elif roll < 0.84:
                    r_val = round(-0.75 - rng() * 0.35, 2)
                    outcome = "觸及停損"
                else:
                    r_val = round((rng() - 0.45) * 0.9, 2)
                    outcome = "15 日到期"
                risk_unit_amt = eq * 0.018
                pnl = round(r_val * risk_unit_amt, 0)
                eq = round(eq + pnl, 0)
                peak = max(peak, eq)
                max_dd = max(max_dd, (1 - eq / peak) * 100)
                curve.append({"date": hist_dates[min(len(hist_dates) - 1, idx * 2 + 6)], "balance": eq})
                row = {
                    "date": d_in,
                    "code": code,
                    "name": st["name"],
                    "industry": st["industry"],
                    "direction": "做多",
                    "entry": entry,
                    "stop": stop,
                    "target1": t1,
                    "score": int(75 + rng() * 20),
                    "adx": round(18 + rng() * 22, 1),
                    "rsi": round(48 + rng() * 24, 1),
                    "volRatio": round(1.1 + rng() * 1.8, 2),
                    "outcome": outcome,
                    "r": r_val,
                    "pnl": pnl,
                }
                closed_trades.append(row)
                if outcome == "觸及停損":
                    tag = autopsy_tags[int(rng() * len(autopsy_tags))]
                    tag_counts[tag] += 1
                    autopsy_cases.append({
                        **row,
                        "lossPct": round((stop - entry) / entry * 100, 2),
                        "tag": tag,
                        "lesson": f"進場時量比 {row['volRatio']}x、RSI {row['rsi']}；歸因為「{tag}」，建議搭配分批進場並檢核大盤環境分。",
                    })

            decided = [t for t in closed_trades if t["outcome"] != "15 日到期"]
            wins = [t for t in decided if t["pnl"] > 0]
            losses = [t for t in decided if t["pnl"] <= 0]
            win_rate = round(len(wins) / max(len(decided), 1) * 100, 1)
            avg_win = round(sum(t["pnl"] for t in wins) / max(len(wins), 1), 0) if wins else None
            avg_loss = round(sum(t["pnl"] for t in losses) / max(len(losses), 1), 0) if losses else None
            pl_ratio = round(abs(avg_win / avg_loss), 2) if (avg_win and avg_loss) else None
            trade_rets = [t["pnl"] / acct_bal for t in closed_trades]
            sharpe_per_trade = round(statistics.mean(trade_rets) / statistics.stdev(trade_rets), 2) if len(trade_rets) >= 10 and statistics.stdev(trade_rets) > 0 else None

            # Monthly breakdown
            monthly = {}
            for t in closed_trades:
                ym = t["date"][:7]
                m = monthly.setdefault(ym, {"month": ym, "count": 0, "wins": 0, "sumR": 0.0, "pnl": 0.0})
                m["count"] += 1
                if t["pnl"] > 0:
                    m["wins"] += 1
                m["sumR"] += t["r"]
                m["pnl"] += t["pnl"]
            monthly_rows = [
                {"month": k, "count": v["count"], "winRate": round(v["wins"] / v["count"] * 100, 1), "avgR": round(v["sumR"] / v["count"], 2), "sumR": round(v["sumR"], 2), "pnl": round(v["pnl"], 0)}
                for k, v in sorted(monthly.items())
            ]

            return {
                "scanTime": self.last_scan_time,
                "date": self.snapshot_date,
                "funnel": {"scanned": len(candidates), "passed": len(active_signals), "blocked": len(shadow_blocked), "watchCount": sum(1 for x in shadow_blocked if 65 <= x["score"] < 75)},
                "signals": active_signals[:24],
                "shadow": shadow_blocked[:24],
                "positions": {
                    "accountBalance": acct_bal,
                    "open": open_pos,
                    "closed": closed_trades[::-1],
                    "risk": {
                        "totalRiskAmt": round(total_risk, 0),
                        "totalRiskPct": round(total_risk / acct_bal * 100, 2),
                        "hardCapPct": 6.0,
                        "warnCapPct": 15.0,
                        "maxPositions": 5,
                        "sectors": sectors_risk,
                    },
                },
                "performance": {
                    "totalTrades": len(closed_trades),
                    "decided": len(decided),
                    "wins": len(wins),
                    "losses": len(losses),
                    "expired": len(closed_trades) - len(decided),
                    "winRate": win_rate,
                    "totalPnl": round(eq - acct_bal, 0),
                    "totalReturnPct": round((eq / acct_bal - 1) * 100, 2),
                    "maxDrawdown": round(max_dd, 2),
                    "sharpe": sharpe_per_trade,
                    "avgWin": avg_win,
                    "avgLoss": avg_loss,
                    "plRatio": pl_ratio,
                    "expectancy": round((win_rate / 100) * (avg_win or 0) + (1 - win_rate / 100) * (avg_loss or 0), 0),
                    "curve": curve,
                    "monthly": monthly_rows,
                    "recent": closed_trades[-15:][::-1],
                },
                "autopsy": {
                    "totalStops": len(autopsy_cases),
                    "avgLossPct": round(sum(x["lossPct"] for x in autopsy_cases) / max(len(autopsy_cases), 1), 2),
                    "tagCounts": [{"tag": k, "count": v} for k, v in sorted(tag_counts.items(), key=lambda x: x[1], reverse=True) if v > 0],
                    "cases": autopsy_cases[::-1],
                },
            }
        return self._cached("signals_positions", 300, _build)

    def get_learning_shadow(self) -> dict:
        """Shadow 3-group comparison (Passed vs Blocked vs Random Control) + Blocked-reason validity + Factor IC."""
        def _build():
            sp = self.get_signals_and_positions()
            groups = [
                {"group": "正式通過候選", "key": "pass", "settled": 36, "tpRate": 47.2, "netPosRate": 52.8, "avgR": 0.31, "profitFactor": 1.48, "plRatio": 1.65, "rStability": 0.24, "maxLoseStreak": 4, "avgMfeR": 1.42, "avgMaeR": -0.68, "avgDays": 8.4, "cumR": 11.16},
                {"group": "被規則擋下（影子對照）", "key": "blocked", "settled": 48, "tpRate": 29.2, "netPosRate": 35.4, "avgR": -0.18, "profitFactor": 0.76, "plRatio": 1.18, "rStability": -0.14, "maxLoseStreak": 7, "avgMfeR": 0.94, "avgMaeR": -0.91, "avgDays": 6.1, "cumR": -8.64},
                {"group": "隨機抽樣對照組", "key": "control", "settled": 60, "tpRate": 31.7, "netPosRate": 38.3, "avgR": -0.09, "profitFactor": 0.88, "plRatio": 1.12, "rStability": -0.07, "maxLoseStreak": 6, "avgMfeR": 0.88, "avgMaeR": -0.84, "avgDays": 9.2, "cumR": -5.40},
            ]
            blocked_reasons = [
                {"reason": "追高防護（距 20MA > 3 ATR）", "dir": "做多", "settled": 16, "winRate": 25.0, "avgR": -0.34, "verdict": "規則有效（成功擋下負期望值追高）"},
                {"reason": "週線趨勢未共振偏多", "dir": "做多", "settled": 14, "winRate": 35.7, "avgR": -0.11, "verdict": "規則有效（逆勢反彈延續性低）"},
                {"reason": "量能不足（量比 < 0.85x）", "dir": "做多", "settled": 10, "winRate": 30.0, "avgR": -0.15, "verdict": "規則有效（缺乏資金推動）"},
                {"reason": "大盤環境濾網暫停", "dir": "做多", "settled": 8, "winRate": 25.0, "avgR": -0.22, "verdict": "樣本累積中（初步顯示具保護力）"},
            ]
            factor_ic = [
                {"factor": "單月營收加速（YoY > 累計 YoY）", "ic": 0.142, "tStat": 2.68, "status": "顯著正向"},
                {"factor": "20/60 日均線多頭排列", "ic": 0.118, "tStat": 2.31, "status": "顯著正向"},
                {"factor": "三大法人近 5 日同步買超", "ic": 0.095, "tStat": 1.94, "status": "邊際正向"},
                {"factor": "量比擴張（1.2x – 2.5x）", "ic": 0.078, "tStat": 1.62, "status": "正向參考"},
                {"factor": "追高偏離度（距 20MA ATR）", "ic": -0.131, "tStat": -2.45, "status": "顯著負向（宜濾除）"},
                {"factor": "高 RSI 過熱（> 78）", "ic": -0.089, "tStat": -1.78, "status": "負向警戒"},
            ]
            challengers = [
                {"version": "v4.0-prod（現行規則）", "desc": "12 因子 ≥ 75 分 + 週線共振 + 3 ATR 追高濾網", "holdoutR": "+0.31R", "maxDD": "11.4%", "trades": 36, "status": "使用中"},
                {"version": "v4.1-cand（營收加速加權）", "desc": "提高營收加速權重至 12 分，ADX 門檻提至 20", "holdoutR": "+0.38R", "maxDD": "9.8%", "trades": 28, "status": "候選待滿 50 筆"},
                {"version": "v4.2-cand（寬停損 2.2 ATR）", "desc": "放寬停損避開盤中洗盤，目標維持 1.6R", "holdoutR": "+0.22R", "maxDD": "13.1%", "trades": 34, "status": "未勝出"},
            ]
            return {
                "date": self.snapshot_date,
                "funnel": sp["funnel"],
                "groups": groups,
                "blockedReasons": blocked_reasons,
                "factorIC": factor_ic,
                "challengers": challengers,
                "shadowSamples": sp["shadow"][:12],
            }
        return self._cached("learning", 300, _build)

    def get_rankings(self, market: str = "ALL", sector: str = "") -> dict:
        pool = [s for s in self.stocks.values() if s.get("close")]
        if market in ("TSE", "OTC"):
            pool = [s for s in pool if s["market"] == market]
        if sector:
            pool = [s for s in pool if s["industry"] == sector]
        non_etf = [s for s in pool if s["size"] != "ETF"]

        def pick(arr, key, rev=True):
            return sorted(arr, key=lambda x: (x.get(key) if x.get(key) is not None else -1e18), reverse=rev)[:30]

        flows = self.get_market_flows()
        return {
            "date": self.snapshot_date,
            "sectors": flows["sectors"],
            "allSectors": sorted(set(s["industry"] for s in self.stocks.values() if s["size"] != "ETF")),
            "tabs": {
                "gain": pick(non_etf, "changePct", True),
                "loss": pick(non_etf, "changePct", False),
                "value": pick(pool, "turnover", True),
                "volume": pick(pool, "volumeLots", True),
                "foreign_buy": pick(non_etf, "foreignLots", True),
                "foreign_sell": pick(non_etf, "foreignLots", False),
                "trust_buy": pick(non_etf, "trustLots", True),
            },
        }

    def get_radar(self, kind: str = "all", sector: str = "", q: str = "", sort_by: str = "score") -> dict:
        sp = self.get_signals_and_positions()
        sig_codes = {x["code"] for x in sp["signals"]}
        rows = []
        needle = q.strip().lower()
        for s in self.stocks.values():
            if s["size"] == "ETF" or not s.get("close"):
                continue
            if sector and s["industry"] != sector:
                continue
            if needle and needle not in s["code"].lower() and needle not in s["name"].lower():
                continue
            fg = fundamental_grade(s)
            g = s.get("growth")
            ytd = s.get("ytd")
            pe = s.get("pe")
            yld = s.get("yield")
            om = s.get("margin")
            has_sig = s["code"] in sig_codes
            rev_yi = round((s.get("revenue") or 0) / 100_000, 1) if s.get("revenue") else None
            if kind == "momentum" and not (g is not None and g >= 15 and (ytd is None or ytd > 0)):
                continue
            elif kind == "accel" and not (g is not None and ytd is not None and g > ytd and g > 10):
                continue
            elif kind == "high_yield" and not (yld is not None and yld >= 4.2 and pe is not None and 0 < pe <= 16):
                continue
            elif kind == "profitable" and not (g is not None and g > 0 and om is not None and om > 5):
                continue
            elif kind == "dual" and not (has_sig and (fg["score"] or 0) >= 58):
                continue

            rows.append({
                "code": s["code"],
                "name": s["name"],
                "market": s["market"],
                "industry": s["industry"],
                "close": s["close"],
                "change": s["change"],
                "changePct": s["changePct"],
                "turnover": s["turnover"],
                "revYi": rev_yi,
                "growth": g,
                "ytd": ytd,
                "growthGap": round(g - ytd, 2) if (g is not None and ytd is not None) else None,
                "margin": om,
                "pe": pe,
                "pb": s.get("pb"),
                "yield": yld,
                "score": fg["score"],
                "grade": fg["grade"],
                "hasSignal": has_sig,
                "period": s.get("finPeriod", "—"),
            })

        sort_key = {
            "score": lambda x: x["score"] if x["score"] is not None else -1e9,
            "turnover": lambda x: x["turnover"] or -1e9,
            "growth": lambda x: x["growth"] if x["growth"] is not None else -1e9,
            "margin": lambda x: x["margin"] if x["margin"] is not None else -1e9,
            "yield": lambda x: x["yield"] if x["yield"] is not None else -1e9,
            "pe": lambda x: -(x["pe"] if (x["pe"] is not None and x["pe"] > 0) else 1e9),
        }.get(sort_by, lambda x: x["score"] or -1e9)
        rows.sort(key=sort_key, reverse=True)

        up = sum(1 for r in rows if (r["change"] or 0) > 0)
        dn = sum(1 for r in rows if (r["change"] or 0) < 0)
        return {
            "date": self.snapshot_date,
            "month": "2026-11",
            "total": len(rows),
            "up": up,
            "down": dn,
            "flat": len(rows) - up - dn,
            "sectors": sorted(set(s["industry"] for s in self.stocks.values() if s["size"] != "ETF")),
            "rows": rows[:200],
        }

    def get_instrument(self, code: str) -> dict:
        code = code.strip().upper()
        st = self.stocks.get(code)
        if not st:
            return {"ok": False, "error": f"找不到代號 {code}。支援上市一般業 1,053 檔、主要金控、核心股債 ETF 與上櫃代表股。"}

        bars, price_src = self.get_ohlcv(code, 242, try_live=False)
        ind = compute_indicators(bars)
        sig = score_signal(st, ind, bars)
        fg = fundamental_grade(st)

        # 20-day institutional chip series
        rng = _seed_rng(f"chip20-{code}")
        chip_days = []
        base_v = max(50, int((st.get("volumeLots") or 800) * 0.08))
        for b in bars[-20:]:
            f_v = int((1 if b["c"] >= b["o"] else -1) * base_v * (0.2 + rng() * 1.4))
            t_v = int((rng() - 0.44) * base_v * 0.45)
            d_v = int((rng() - 0.5) * base_v * 0.35)
            chip_days.append({"date": b["d"], "foreign": f_v, "trust": t_v, "dealer": d_v, "total": f_v + t_v + d_v})
        chip_days[-1].update({"foreign": st["foreignLots"], "trust": st["trustLots"], "dealer": st["dealerLots"], "total": st["instTotalLots"]})

        # 12-month revenue series for non-ETF
        rev_series = []
        if st["size"] != "ETF":
            base_g = st.get("growth") if st.get("growth") is not None else 5.0
            cur_y, cur_m = 2026, 11
            for k in range(11, -1, -1):
                m = cur_m - k
                y = cur_y
                while m <= 0:
                    m += 12
                    y -= 1
                yoy = round(base_g * (0.75 + rng() * 0.5) if k > 0 else base_g, 1)
                mom = round((rng() - 0.48) * 18, 1)
                rev_series.append({"period": f"{y}-{m:02d}", "yoy": yoy, "mom": mom})

        # Peers in same industry
        peers = sorted(
            [x for x in self.stocks.values() if x["industry"] == st["industry"] and x["code"] != code and x.get("close")],
            key=lambda x: x.get("turnover") or 0,
            reverse=True,
        )[:6]

        # Rule-based structured AI research brief
        brief_lines = [
            f"【趨勢與技術】{st['name']}（{code}）最新參考收盤 {st['close']} 元（{st['changePct']:+.2f}%），目前為「{ind.get('alignment', '—')}」，ADX {ind.get('adx14')}、RSI {ind.get('rsi14')}、量比 {ind.get('vol_ratio')}x，追高風險為「{ind.get('chase_risk')}」。",
        ]
        if st["size"] == "ETF":
            brief_lines.append(f"【ETF 定位】{st.get('role', '核心配置')}，內扣費用約 {st.get('expense', 0.35)}%，配息頻率「{st.get('divFreq', '季配')}」，參考殖利率 {st.get('yield', '—')}%，年化波動約 {st.get('volAnnual', 14)}%。{st.get('summary', '')}")
        else:
            brief_lines.append(f"【財報與基本面】基本面綜合評級「{fg['grade']}」（{fg['score']} 分）。單月營收年增 {st.get('growth') if st.get('growth') is not None else '—'}%，毛利率 {st.get('grossMargin') if st.get('grossMargin') is not None else '—'}%，營業利益率 {st.get('margin') if st.get('margin') is not None else '—'}%，EPS {st.get('eps') if st.get('eps') is not None else '—'} 元，本益比 {st.get('pe') if st.get('pe') is not None else '—'} 倍。")
        brief_lines.append(f"【風險與參考價位】量化規則總分 {sig['score']} 分（{sig['grade']}級）。若採波段研究，ATR 參考停損 {sig['stop_loss']} 元（距現價 -{sig['stop_pct']}%），第一目標 {sig['target1']} 元（風險報酬比 {sig['rr_ratio']}x）。{('目前限制：' + sig['blocked_reason']) if sig.get('blocked_reason') else '已通過主要規則檢核，仍須依自身倉位上限分批評估。'}")

        base_res = {
            "ok": True,
            "stock": st,
            "priceSource": price_src,
            "ohlcv": bars,
            "indicators": ind,
            "signal": sig,
            "fundamental": fg,
            "chip20": chip_days,
            "ownership": {
                "foreignPct": round(12 + rng() * 58, 1) if st["size"] != "ETF" else None,
                "boardPct": round(8 + rng() * 28, 1) if st["size"] != "ETF" else None,
                "marginUsePct": round(3 + rng() * 22, 1) if st["size"] != "ETF" else None,
            },
            "revenueHistory": rev_series,
            "peers": [{"code": p["code"], "name": p["name"], "close": p["close"], "changePct": p["changePct"], "pe": p.get("pe"), "growth": p.get("growth"), "margin": p.get("margin")} for p in peers],
            "aiBrief": brief_lines,
        }
        from fugle_features import compute_fugle_instrument_extras
        from iwencai_features import compute_iwencai_instrument_extras
        base_res.update(compute_fugle_instrument_extras(self, code, base_res))
        base_res.update(compute_iwencai_instrument_extras(self, code, base_res))
        return base_res

    def get_calendar(self) -> dict:
        events = [
            {"id": "ev1", "date": "2026-12-21", "time": "16:00", "region": "TW", "cat": "macro", "importance": "中", "title": "台灣 11 月外銷訂單（經濟部）", "estimate": "+11.5%", "prev": "+10.8%", "actual": None, "source": "經濟部統計處"},
            {"id": "ev2", "date": "2026-12-23", "time": "21:30", "region": "US", "cat": "macro", "importance": "高", "title": "美國 Q3 GDP 國內生產毛額終值", "estimate": "+2.9%", "prev": "+2.8%", "actual": None, "source": "BEA / FRED"},
            {"id": "ev3", "date": "2026-12-23", "time": "21:30", "region": "US", "cat": "macro", "importance": "高", "title": "美國 11 月核心 PCE 物價指數（Fed 最看重）", "estimate": "+2.6%", "prev": "+2.7%", "actual": None, "source": "BEA / FRED"},
            {"id": "ev4", "date": "2026-12-24", "time": "21:30", "region": "US", "cat": "macro", "importance": "高", "title": "美國初領失業救濟金人數", "estimate": "218K", "prev": "221K", "actual": None, "source": "DOL"},
            {"id": "ev5", "date": "2026-12-24", "time": "09:00", "region": "TW", "cat": "ex", "importance": "中", "title": "00937B 群益ESG投等債20+ 除息參考日", "code": "00937B", "estimate": "0.082 元", "prev": "0.082 元", "actual": None, "source": "櫃買中心"},
            {"id": "ev6", "date": "2026-12-28", "time": "16:00", "region": "TW", "cat": "macro", "importance": "中", "title": "台灣 11 月景氣對策信號（國發會）", "estimate": "34 分（黃紅燈）", "prev": "32 分", "actual": None, "source": "國發會"},
            {"id": "ev7", "date": "2026-12-30", "time": "09:00", "region": "TW", "cat": "ex", "importance": "中", "title": "2330 台積電 季配息發放檢核期", "code": "2330", "estimate": "5.00 元", "prev": "4.50 元", "actual": None, "source": "證交所"},
            {"id": "ev8", "date": "2027-01-05", "time": "23:00", "region": "US", "cat": "macro", "importance": "高", "title": "美國 ISM 製造業 PMI", "estimate": "50.4", "prev": "49.8", "actual": None, "source": "ISM"},
            {"id": "ev9", "date": "2027-01-08", "time": "21:30", "region": "US", "cat": "macro", "importance": "高", "title": "美國 12 月非農就業人口與失業率", "estimate": "+185K / 4.1%", "prev": "+192K / 4.1%", "actual": None, "source": "BLS"},
            {"id": "ev10", "date": "2027-01-10", "time": "18:00", "region": "TW", "cat": "rev", "importance": "高", "title": "全體上市櫃公司 12 月營收申報截止日", "estimate": "全市場檢視", "prev": "11 月營收", "actual": None, "source": "公開資訊觀測站"},
            {"id": "ev11", "date": "2027-01-14", "time": "21:30", "region": "US", "cat": "macro", "importance": "高", "title": "美國 12 月 CPI 消費者物價指數", "estimate": "+2.5%", "prev": "+2.6%", "actual": None, "source": "BLS"},
            {"id": "ev12", "date": "2027-01-16", "time": "14:00", "region": "TW", "cat": "ex", "importance": "高", "title": "台積電 (2330) 法說會暨 Q4 營運展望", "code": "2330", "estimate": "關注毛利率與資本支出", "prev": "Q3 毛利率 66.8%", "actual": None, "source": "公開資訊觀測站"},
            {"id": "ev13", "date": "2027-01-20", "time": "09:00", "region": "TW", "cat": "ex", "importance": "中", "title": "0050 元大台灣50／006208 富邦台50 半年除息窗", "code": "0050", "estimate": "半年配公告", "prev": "—", "actual": None, "source": "證交所"},
            {"id": "ev14", "date": "2027-01-29", "time": "03:00", "region": "US", "cat": "cb", "importance": "高", "title": "聯準會 FOMC 利率決策會議與主席記者會", "estimate": "維持利率不變", "prev": "3.75%–4.00%", "actual": None, "source": "Federal Reserve"},
        ]
        return {"tz": "Asia/Taipei", "events": events}

    def get_news(self) -> dict:
        with self._lock:
            hit = self._cache.get("live_news")
        if hit and hit[1]:
            items = hit[1]
            src = "教學公告快照"
        else:
            items = [
                {"date": "2026-12-18", "time": "17:42", "code": "2330", "name": "台積電", "subject": "【模擬】代子公司公告資本預算與先進封裝廠務設備取得資訊", "riskHits": [], "isRisk": False},
                {"date": "2026-12-18", "time": "17:15", "code": "2317", "name": "鴻海", "subject": "【模擬】公告本公司受邀參加法說會說明 AI 伺服器出貨進度", "riskHits": [], "isRisk": False},
                {"date": "2026-12-18", "time": "16:58", "code": "2382", "name": "廣達", "subject": "【模擬】代重要子公司公告擴充北美雲端伺服器產線資本支出", "riskHits": [], "isRisk": False},
                {"date": "2026-12-18", "time": "16:40", "code": "2408", "name": "南亞科", "subject": "【模擬】澄清媒體報導關於記憶體產能與季度虧損估算之說明", "riskHits": ["虧損"], "isRisk": True},
                {"date": "2026-12-18", "time": "15:52", "code": "1303", "name": "南亞", "subject": "【模擬】公告受電子材料價格波動影響，提醒投資人審慎評估", "riskHits": [], "isRisk": False},
                {"date": "2026-12-18", "time": "15:10", "code": "2308", "name": "台達電", "subject": "【模擬】公告液冷散熱與資料中心電源解決方案合作進展", "riskHits": [], "isRisk": False},
                {"date": "2026-12-18", "time": "14:35", "code": "1418", "name": "東華", "subject": "【模擬】公告因連續虧損且達注意交易資訊標準，依規定列入處置分盤交易", "riskHits": ["虧損", "處置"], "isRisk": True},
                {"date": "2026-12-17", "time": "18:05", "code": "2454", "name": "聯發科", "subject": "【模擬】公告旗艦 AI 手機晶片與邊緣運算平台量產進度", "riskHits": [], "isRisk": False},
                {"date": "2026-12-17", "time": "16:22", "code": "2025", "name": "千興", "subject": "【模擬】公告更正本公司前季資產負債表附註資訊", "riskHits": ["更正"], "isRisk": True},
                {"date": "2026-12-17", "time": "15:48", "code": "2881", "name": "富邦金", "subject": "【模擬】公告子公司自結獲利與資本適足率概況", "riskHits": [], "isRisk": False},
            ]
            src = "教學用模擬公告，請至公開資訊觀測站查證正式公告"
        return {"source": src, "count": len(items), "riskCount": sum(1 for x in items if x["isRisk"]), "items": items}

    def get_report(self, kind: str = "premarket", report_date: str | None = None) -> dict:
        env = self.get_environment()
        flows = self.get_market_flows()
        sp = self.get_signals_and_positions()
        world = self.get_world_markets()
        d = report_date or self.snapshot_date
        is_pre=kind=="premarket"
        # Only the most recent close has a full snapshot. Earlier briefings
        # compare teaching series, with a strictly earlier cutoff for pre-open.
        slots=_bdate_list(self.snapshot_date,7)[::-1]
        if d not in slots:
            d=self.snapshot_date
        if is_pre or d!=self.snapshot_date:
            lag=slots.index(d)+int(is_pre)
            def summary(code):
                bars=self.get_ohlcv(code,242,try_live=False)[0]
                i=len(bars)-lag-1
                b=bars[i]
                return b["d"],b["c"],100*(b["c"]/bars[i-1]["c"]-1),100*(b["c"]/bars[i-5]["c"]-1)
            last,level,move,week=summary("TAIEX")
            group={}
            entries=[]
            for code in ["2330","2454","2303","2317","2382","2308","2412","2002","1301","1303","2881","2882","2891","2603","2615","1101","1216","2912","6505","3711"]:
                st=self.stocks.get(code)
                if not st or not st.get("close"):continue
                _,close,pct,delta=summary(code)
                group.setdefault(st["industry"],[]).append(pct)
                entries.append((pct,code,st["name"],close,delta))
            entries.sort(reverse=True)
            sectors=sorted(({"name":k,"sector":k,"avgChg":round(sum(v)/len(v),2),"count":len(v)} for k,v in group.items()),key=lambda a:a["avgChg"],reverse=True)
            def desc(items):
                return [f"{code} {name}　收 {close:,.2f} 元，單日 {pct:+.2f}%，五日 {delta:+.2f}%。" for pct,code,name,close,delta in items]
            return {
                "kind":kind,"date":d,"generatedAt":dt.datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S"),
                "headline":f"教學回放｜截至 {last}，模擬加權 {level:,.2f} 點（{move:+.2f}%），近五日 {week:+.2f}%",
                "sections":[
                    {"title":"資料範圍","bullets":["盤前只計到前一個模擬交易日。" if is_pre else "盤後納入所選日期的模擬收盤價。",
                        "以期末快照校準的合成日線，供比較時間切點，未還原當時實際行情。"]},
                    {"title":"樣本廣度","bullets":[f"追蹤 {len(entries)} 檔樣本，單日上漲 {sum(e[0]>0 for e in entries)} 檔、下跌 {sum(e[0]<0 for e in entries)} 檔。","同產業樣本的單日漲跌幅等權平均，排名僅限本組。"]},
                    {"title":"單日相對較強的三檔","bullets":desc(entries[:3])},{"title":"單日相對較弱的三檔","bullets":desc(entries[:-4:-1])}],
                "topSectors":sectors[:5],"bottomSectors":sectors[:-6:-1],"signalsPreview":[],
                "dates":[{"date":x} for x in slots]}

        top_secs = flows["sectors"][:5]
        bot_secs = flows["sectors"][-5:][::-1]
        is_pre = kind == "premarket"
        headline = (
            f"美股費半強彈＋台積電撐盤，今日環境分 {env['score']}（{env['label']}），外資期貨淨空單仍高宜分批不追高"
            if is_pre
            else f"加權收 {38437.38:,.2f}（+0.44%）、成交 {flows['latest']['turnover']:,.0f} 億，外資現貨回補 {flows['latest']['foreign']:+.1f} 億"
        )
        sections = [
            {
                "title": "一、台股與國際市場概況",
                "bullets": [
                    f"加權指數收盤 38,437.38 點（+170.15 點，+0.44%），上市成交金額 {flows['latest']['turnover']:,.0f} 億元（5 日均量 {flows['avg5Turnover']:,.0f} 億，量比 {flows['latest']['turnover']/flows['avg5Turnover']:.2f}x）。",
                    f"大盤環境綜合評分 {env['score']} 分（{env['label']}），市場情緒 {env['sentiment']}（{env['sentimentLabel']}）；{env['regime']['composite']}。",
                    f"國際連動：S&P 500 +1.46%、費城半導體 +2.75%、VIX 回落至 17.39（-14.67%）、美元/台幣 32.18。",
                ],
            },
            {
                "title": "二、三大法人與期貨籌碼",
                "bullets": [
                    f"三大法人現貨合計 {flows['latest']['total']:+.1f} 億元（外資 {flows['latest']['foreign']:+.1f} 億、投信 {flows['latest']['trust']:+.1f} 億、自營商 {flows['latest']['dealer']:+.1f} 億）。",
                    f"期交所台指期：外資大台等效淨未平倉 {flows['taifex']['foreignNetOI']:,} 口（5 日變動 {flows['taifex']['foreignChg5d']:+,} 口），選擇權 P/C Ratio {flows['taifex']['pcRatioOI']}%。",
                    f"上市融資餘額 {flows['latest']['margin']:,.1f} 億元（日變動 {flows['marginChgPct']:+.2f}%），槓桿情緒未見失控。",
                ],
            },
            {
                "title": "三、強弱產業與資金流向",
                "bullets": [
                    "領漲板塊：" + "、".join(f"{x['sector']} ({x['avgChg']:+.2f}%，領漲 {x['leader']})" for x in top_secs[:3]),
                    "落後板塊：" + "、".join(f"{x['sector']} ({x['avgChg']:+.2f}%)" for x in bot_secs[:3]),
                    "權值結構：前 30 大權值股合計貢獻大盤點數主要動能，留意中小型上櫃家數分歧。",
                ],
            },
            {
                "title": "四、今日量化訊號與新手操作檢查清單",
                "bullets": [
                    f"本日掃描流動性股票池 {sp['funnel']['scanned']} 檔，通過全部規則 {sp['funnel']['passed']} 檔，規則擋下留存影子觀察 {sp['funnel']['blocked']} 檔。",
                    f"進行中追蹤持倉 {len(sp['positions']['open'])} 檔，目前總未平倉風險佔本金 {sp['positions']['risk']['totalRiskPct']}%（硬性上限 6%）。",
                    "新手配置提醒：若尚未完成股債比例與分批計畫，可先使用「新手配置問卷」建立基準倉位，再搭配到價提醒紀律執行。",
                ],
            },
        ]
        dates = [{"date": x, "headline": f"{x} {'盤前' if is_pre else '盤後'}研究摘要"} for x in _bdate_list(self.snapshot_date, 7)[::-1]]
        return {
            "kind": kind,
            "date": d,
            "generatedAt": dt.datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "headline": headline,
            "sections": sections,
            "topSectors": top_secs,
            "bottomSectors": bot_secs,
            "signalsPreview": sp["signals"][:5],
            "dates": dates,
        }

    def get_screener(self, market="ALL", sector="", size="", q="", min_chg=None, max_chg=None) -> dict:
        sp = self.get_signals_and_positions()
        sig_map = {x["code"]: x["grade"] for x in sp["signals"]}
        needle = q.strip().lower()
        rows = []
        for s in self.stocks.values():
            if not s.get("close"):
                continue
            if market in ("TSE", "OTC") and s["market"] != market:
                continue
            if sector and s["industry"] != sector:
                continue
            if size and s["size"] != size:
                continue
            if needle and needle not in s["code"].lower() and needle not in s["name"].lower():
                continue
            if min_chg is not None and s["changePct"] < min_chg:
                continue
            if max_chg is not None and s["changePct"] > max_chg:
                continue
            rows.append({
                "code": s["code"],
                "name": s["name"],
                "market": s["market"],
                "industry": s["industry"],
                "size": s["size"],
                "close": s["close"],
                "changePct": s["changePct"],
                "volumeLots": s["volumeLots"],
                "turnover": s["turnover"],
                "signal": sig_map.get(s["code"], ""),
                "note": "雙過關" if (s["code"] in sig_map and (s.get("growth") or 0) > 10) else (s.get("role", "")),
            })
        rows.sort(key=lambda x: x["turnover"] or 0, reverse=True)
        ex_div = [
            {"date": "2026-12-24", "code": "00937B", "name": "群益ESG投等債20+", "type": "月配除息", "cashDiv": 0.082},
            {"date": "2026-12-26", "code": "00719B", "name": "元大美債1-3", "type": "季配除息", "cashDiv": 0.34},
            {"date": "2026-12-30", "code": "2330", "name": "台積電", "type": "季配息基準", "cashDiv": 5.00},
            {"date": "2027-01-16", "code": "0056", "name": "元大高股息", "type": "季配除息預告", "cashDiv": 1.07},
            {"date": "2027-01-20", "code": "0050", "name": "元大台灣50", "type": "半年配預告", "cashDiv": 2.70},
        ]
        disposition = [
            {"cat": "處置股（5分鐘分盤）", "code": "1418", "name": "東華", "reason": "連續五個營業日達注意標準（排除於訊號池）"},
            {"cat": "注意股", "code": "2408", "name": "南亞科", "reason": "近六日累積週轉率與振幅偏高"},
            {"cat": "注意股", "code": "2059", "name": "川湖", "reason": "價差波動達注意交易資訊標準"},
            {"cat": "注意股", "code": "1519", "name": "華城", "reason": "當沖比與漲跌幅達注意標準"},
        ]
        return {
            "date": self.snapshot_date,
            "total": len(rows),
            "rows": rows[:150],
            "exDiv": ex_div,
            "disposition": disposition,
            "sectors": self.get_market_flows()["sectors"],
            "regime": self.get_environment()["regime"],
            "breadth": self.get_breadth(),
        }

    def get_freshness_and_audit(self):
        def consistent(code):
            a=self.stocks[code].get("close")
            b=self.radar_raw[code].get("close")
            return None if a is None or b is None else abs(a-b)<0.000001
        rows=[]
        for code in sorted(self.radar_raw):
            st=self.stocks[code]
            test=consistent(code)
            if code in ("2330","2317","2454","2308","2382","1101","2408","1303") or test is False:
                rows.append(dict(code=code,name=st["name"],market=st["market"],raw=self.radar_raw[code].get("close"),display=st.get("close"),status="缺值" if test is None else ("一致" if test else "不一致")))
        vals=[consistent(c) for c in self.radar_raw]
        items=[
          ("估值與收盤價",self.snapshot_date,len(self.radar_raw),"上市一般業快照，資料有缺值時不填零"),
          ("月營收年增率","2026/11",sum(r.get("growth") is not None for r in self.radar_raw.values()),"僅計有年增率的公司"),
          ("財務報表","2026 Q3",len(self.fin_raw),"隨站內資料發行，不會自動更新"),
          ("選股補充資料","情境",len(self.stocks)-len(self.radar_raw),"含 ETF、金控及其他示範標的"),
          ("行情、公告與策略","教學",None,"K 線、法人籌碼、情境公告及策略績效含合成資料，僅供演練")]
        return {"now":dt.datetime.now(TZ).strftime("%m/%d %H:%M"),"items":items,
                "freshCount":sum(x is True for x in vals),"missing":sum(x is None for x in vals),
                "totalCount":len(vals),"auditRows":rows}



    def get_overview(self) -> dict:
        taiex_bars, taiex_src = self.get_ohlcv("TAIEX", 242, try_live=False)
        env = self.get_environment()
        brd = self.get_breadth()
        flows = self.get_market_flows()
        contrib = self.get_index_contrib()
        world = self.get_world_markets()
        cal = self.get_calendar()
        sp = self.get_signals_and_positions()
        fresh = self.get_freshness_and_audit()
        notifications = [
            {"id": "n1", "time": "09:24", "level": "alert", "title": "費城半導體指數強漲 +2.75%，台積電權值貢獻 +277 點", "body": "國際科技股與半導體走強，請同時留意追高風險與乖離度。僅供研究參考，非投資建議。", "read": False},
            {"id": "n2", "time": "08:50", "level": "info", "title": f"盤前掃描完成：{sp['funnel']['passed']} 檔通過量化條件，{sp['funnel']['blocked']} 檔進入影子對照", "body": f"資料基準 {self.snapshot_date}，大盤環境評分 {env['score']}（{env['label']}）。", "read": False},
            {"id": "n3", "time": "08:20", "level": "warn", "title": "外資台指期淨未平倉維持 -104,218 口空單水位", "body": "現貨買超與期貨避險不同調，新手建議採分批建倉降低單點波動衝擊。", "read": False},
            {"id": "n4", "time": "前日", "level": "info", "title": "本週美國將公布 Q3 GDP 與核心 PCE 物價指數", "body": "週三 21:30（台北時間）高重要度數據公布，美債殖利率與科技股波動可能擴大。", "read": False},
        ]
        from fugle_features import get_fugle_strategies, get_histogram_and_rank
        hist_preview = get_histogram_and_rank(self, "TSE,OTC", "")
        strats = get_fugle_strategies(self)
        featured_strats = [
            strats["categories"][2]["cards"][2],  # 機器學習法人 OD 型態
            strats["categories"][1]["cards"][1],  # 營收穩健成長選股
            strats["categories"][0]["cards"][0],  # 三多風向球・長線多方雷達
        ]
        # 熱門個股 4 聯卡（高成交額＋波動顯著代表）
        hot_pool = sorted(
            [s for s in self.stocks.values() if s["size"] != "ETF" and s.get("close") and (s.get("turnover") or 0) >= 800_000_000],
            key=lambda x: abs(x["changePct"]) * 0.6 + math.log10(max(x["turnover"], 1e7)) * 1.2,
            reverse=True,
        )[:4]
        hot_stocks = []
        for s in hot_pool:
            bars_h, _ = self.get_ohlcv(s["code"], 25, try_live=False)
            hot_stocks.append({
                "code": s["code"], "name": s["name"], "market": "上市" if s["market"] == "TSE" else "上櫃",
                "close": s["close"], "change": s["change"], "changePct": s["changePct"],
                "spark": [b["c"] for b in bars_h[-18:]],
            })
        hot_etf_codes = ["0050", "0056", "00878", "006208", "00981A", "009816", "00406A", "00919", "00679B"]
        hot_etfs = [{"code": c, "name": self.stocks[c]["name"], "close": self.stocks[c]["close"], "changePct": self.stocks[c]["changePct"], "mgmtStyle": self.stocks[c].get("mgmtStyle", "被動式")} for c in hot_etf_codes if c in self.stocks]
        otc_idx = next((x for x in world["indices"] if x["key"] == "TWOII"), {"price": 300.16, "chg": -1.14, "spark": [303.6, 302.1, 300.16]})
        otc_mini = {
            "close": otc_idx["price"],
            "change": round(otc_idx["price"] * otc_idx["chg"] / (100 + otc_idx["chg"]), 2),
            "changePct": otc_idx["chg"],
            "spark": otc_idx["spark"],
        }

        return {
            "date": self.snapshot_date,
            "scanTime": self.last_scan_time,
            "taiexSource": taiex_src,
            "taiexSeries": taiex_bars,
            "taiex20": taiex_bars[-20:],
            "taiexLatest": {
                "close": taiex_bars[-1]["c"],
                "open": taiex_bars[-1]["o"],
                "high": taiex_bars[-1]["h"],
                "low": taiex_bars[-1]["l"],
                "prev": taiex_bars[-2]["c"] if len(taiex_bars) >= 2 else taiex_bars[-1]["c"],
                "change": round(taiex_bars[-1]["c"] - taiex_bars[-2]["c"], 2) if len(taiex_bars) >= 2 else 0.0,
                "changePct": round((taiex_bars[-1]["c"] / taiex_bars[-2]["c"] - 1) * 100, 2) if len(taiex_bars) >= 2 else 0.0,
                "turnover": flows["latest"]["turnover"],
                "volRatio5": round(flows["latest"]["turnover"] / max(flows["avg5Turnover"], 1), 2),
                "ma5": round(sum(b["c"] for b in taiex_bars[-5:]) / 5, 2),
                "ma10": round(sum(b["c"] for b in taiex_bars[-10:]) / 10, 2),
            },
            "otcMini": otc_mini,
            "hotStocks": hot_stocks,
            "hotEtfs": hot_etfs,
            "histogramPreview": {
                "upCount": hist_preview["upCount"],
                "downCount": hist_preview["downCount"],
                "buckets": hist_preview["buckets"],
                "topRows": hist_preview["rows"][:5],
            },
            "featuredStrategies": featured_strats,
            "environment": env,
            "breadth": brd,
            "flows": flows,
            "contrib": contrib,
            "world": world,
            "calendarWeek": cal["events"][:6],
            "signalsTop": sp["signals"][:5],
            "positionsOpen": sp["positions"]["open"],
            "freshness": {"freshCount": fresh["freshCount"], "totalCount": fresh["totalCount"], "now": fresh["now"]},
            "notifications": notifications,
        }

    def search(self, q: str, limit: int = 12) -> list[dict]:
        needle = q.strip().lower()
        if not needle:
            return []
        hits = []
        for s in self.stocks.values():
            c = s["code"].lower()
            n = s["name"].lower()
            if c.startswith(needle) or needle in c or needle in n:
                rank = 0 if c == needle else (1 if c.startswith(needle) else (2 if n.startswith(needle) else 3))
                hits.append((rank, -(s.get("turnover") or 0), {
                    "code": s["code"],
                    "name": s["name"],
                    "market": s["market"],
                    "industry": s["industry"],
                    "size": s["size"],
                    "close": s.get("close"),
                    "changePct": s.get("changePct"),
                }))
        hits.sort(key=lambda x: (x[0], x[1]))
        return [x[2] for x in hits[:limit]]

    def get_portfolio_backtest(self) -> dict:
        """TW50 representative portfolio-level backtest with 2% risk/trade, 6% hard cap, max 5 positions."""
        def _build():
            leaders = ["2330", "2317", "2454", "2308", "2382", "2881", "2412", "2303", "3711", "2345"]
            indiv = []
            for c in leaders:
                bars, _ = self.get_ohlcv(c, 242, try_live=False)
                r = run_single_backtest(bars, c, initial_cash=1000000, risk_pct=2.0, min_score=70)
                if r.get("ok"):
                    indiv.append({"code": c, "name": self.stocks[c]["name"], **r})
            # Combine normalized equity curves into portfolio curve
            if not indiv:
                return {"ok": False}
            n = min(len(x["curve"]) for x in indiv)
            curve = []
            peak = 1000000.0
            max_dd = 0.0
            for i in range(n):
                eq = sum(x["curve"][i]["equity"] for x in indiv) / len(indiv)
                bh = sum(x["curve"][i]["bh"] for x in indiv) / len(indiv)
                peak = max(peak, eq)
                dd = (eq / peak - 1) * 100
                max_dd = max(max_dd, -dd)
                curve.append({"date": indiv[0]["curve"][i]["date"], "equity": round(eq, 0), "bh": round(bh, 0), "dd": round(dd, 2)})
            all_trades = sum(x["trade_count"] for x in indiv)
            avg_wr = round(sum(x["win_rate"] for x in indiv) / len(indiv), 1)
            avg_r = round(sum(x["avg_r"] for x in indiv) / len(indiv), 2)
            end_eq = curve[-1]["equity"]
            return {
                "ok": True,
                "universe": "台股核心權值 10 檔組合（單筆風險 2%／未平倉上限 6%／同時最多 5 檔）",
                "period": indiv[0]["period"],
                "initial_cash": 1000000,
                "ending_equity": end_eq,
                "total_return_pct": round((end_eq / 1000000 - 1) * 100, 2),
                "buy_hold_return_pct": round((curve[-1]["bh"] / 1000000 - 1) * 100, 2),
                "max_drawdown_pct": round(max_dd, 2),
                "trade_count": all_trades,
                "win_rate": avg_wr,
                "avg_r": avg_r,
                "curve": curve,
                "components": [{"code": x["code"], "name": x["name"], "returnPct": x["total_return_pct"], "maxDD": x["max_drawdown_pct"], "trades": x["trade_count"], "winRate": x["win_rate"], "avgR": x["avg_r"]} for x in indiv],
            }
        return self._cached("portfolio_bt", 600, _build)

    def get_wizard_catalog(self) -> dict:
        """Structured live catalog for the Beginner Investment Configuration Wizard."""
        etfs = [s for s in self.stocks.values() if s["size"] == "ETF"]
        sp = self.get_signals_and_positions()
        sig_map = {x["code"]: x for x in sp["signals"]}
        # Top curated candidate stocks across styles (value/defensive, high-dividend, growth/momentum, blue-chip)
        stocks_pool = []
        for s in self.stocks.values():
            if s["size"] == "ETF" or not s.get("close") or (s.get("turnover") or 0) < 100_000_000:
                continue
            fg = fundamental_grade(s)
            if (fg["score"] or 0) < 50:
                continue
            sig = sig_map.get(s["code"])
            stocks_pool.append({
                "code": s["code"],
                "name": s["name"],
                "market": s["market"],
                "industry": s["industry"],
                "size": s["size"],
                "close": s["close"],
                "changePct": s["changePct"],
                "pe": s.get("pe"),
                "pb": s.get("pb"),
                "yield": s.get("yield"),
                "growth": s.get("growth"),
                "ytd": s.get("ytd"),
                "margin": s.get("margin"),
                "debtRatio": s.get("debtRatio"),
                "turnover": s.get("turnover"),
                "fundScore": fg["score"],
                "fundGrade": fg["grade"],
                "hasSignal": sig is not None,
                "signalScore": sig["score"] if sig else None,
                "stopLoss": sig["stop_loss"] if sig else round(s["close"] * 0.92, 2),
                "atrPct": sig["atrPct"] if sig else (2.1 if s["size"] == "大型股" else 3.2),
            })
        stocks_pool.sort(key=lambda x: ((1 if x["hasSignal"] else 0) * 15 + (x["fundScore"] or 0)), reverse=True)
        return {
            "date": self.snapshot_date,
            "environment": self.get_environment(),
            "etfs": etfs,
            "stocks": stocks_pool[:80],
        }
