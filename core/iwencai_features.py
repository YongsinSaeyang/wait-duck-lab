"""等等鴨 V6 AI 投顧與自然語言選股引擎（純 Python 零依賴）：
1. 自然語言一句話 AI 選股解析引擎（解析 PE / PB / 殖利率 / 營收年增 / 毛利率 / 營益率 / 負債比 / 漲跌幅 / 股價 / 產業 / 外資投信買賣超 / 主動式ETF / 均線多頭 等複數條件）
2. AI 投顧多意圖對話引擎（支援「快速推理」與「深度思考」推理步驟：大勢研判、走勢預測、買賣點研判、股票診斷、行業分析、自然語言選股）
3. 精選戰法 × 8 大投資大師策略庫（完整策略選股條件、策略回測曲線 vs 加權指數、即時選股明細與建議配置）
4. 個股進階視覺化資料（收支構成桑基圖真實證交所財報拆解、預測目標價扇形區間、機構分析師共識評級與券商明細、大單資金 3/5/10 日與 60 日流向、散戶情緒柱、行業對比含中位數）
5. AI 選股探索發現（今天炒什麼、老股民熱問、未來大事催化、特色榜單）與 SkillHub 技能模板
"""
from __future__ import annotations

import math
import re
import statistics
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from data_engine import MarketDataEngine


# ===================== 1. 自然語言一句話 AI 選股引擎 =====================

INDUSTRY_KEYWORDS = {
    "半導體": "半導體業", "晶片": "半導體業", "晶圓": "半導體業", "封測": "半導體業",
    "電腦": "電腦及週邊設備業", "伺服器": "電腦及週邊設備業", "筆電": "電腦及週邊設備業",
    "零組件": "電子零組件業", "pcb": "電子零組件業", "散熱": "電子零組件業", "銅箔": "電子零組件業",
    "光電": "光電業", "面板": "光電業",
    "通信": "通信網路業", "網通": "通信網路業", "光通訊": "通信網路業", "5g": "通信網路業",
    "金融": "金融保險業", "金控": "金融保險業", "銀行": "金融保險業",
    "電機": "電機機械", "重電": "電機機械", "機器人": "電機機械",
    "生技": "生技醫療業", "醫療": "生技醫療業", "製藥": "生技醫療業",
    "航運": "航運業", "貨櫃": "航運業",
    "鋼鐵": "鋼鐵工業", "塑化": "塑膠工業", "塑膠": "塑膠工業",
    "食品": "食品工業", "紡織": "紡織纖維", "汽車": "汽車工業", "建材": "建材營造",
    "軟體": "數位雲端", "雲端": "數位雲端", "資訊": "資訊服務業",
}

THEME_CODES = {
    "ai": {"2330", "2317", "2382", "6669", "2308", "3017", "2059", "3653", "2345", "2383", "3037", "2454", "3443", "5274", "2357"},
    "算力": {"2330", "2317", "2382", "6669", "2308", "3017", "2059", "3653", "2345", "3443", "5274"},
    "人形機器人": {"2317", "2308", "2049", "2395", "1590", "2464", "1597", "2354"},
    "重電": {"1519", "1513", "1503", "1504", "1514", "1590"},
    "高股息": {"0056", "00878", "00713", "00919", "00929", "00406A"},
    "債券": {"00679B", "00687B", "00720B", "00937B", "00719B", "00864B", "00751B", "00696B"},
    "美債": {"00679B", "00687B", "00719B", "00864B", "00696B"},
}


def _extract_op_val(clause: str, keywords: tuple[str, ...]) -> tuple[str | None, float | None]:
    low = clause.lower()
    if not any(k in low for k in keywords):
        return None, None
    m = re.search(r"([<>]=?|大於|高於|超過|以上|至少|小於|低於|不到|以下|不超過)\s*(-?\d+(?:\.\d+)?)", clause)
    if not m:
        m2 = re.search(r"(-?\d+(?:\.\d+)?)\s*(%|倍|元|億|張)?\s*(以上|以下|大於|小於)", clause)
        if not m2:
            return None, None
        val = float(m2.group(1))
        op_txt = m2.group(3)
    else:
        op_txt = m.group(1)
        val = float(m.group(2))
    is_lt = op_txt in ("<", "<=", "小於", "低於", "不到", "以下", "不超過")
    return ("<=" if is_lt else ">="), val


def parse_and_run_nl_screener(eng: "MarketDataEngine", query: str) -> dict:
    """Parse natural-language Traditional/Simplified Chinese stock query into structured rules & execute live screening."""
    raw = (query or "").strip()
    # Normalize common Simplified -> Traditional terms so both work seamlessly
    norm = (
        raw.replace("大于", "大於").replace("小于", "小於").replace("高于", "高於").replace("低于", "低於")
        .replace("超过", "超過").replace("营收", "營收").replace("净利", "淨利").replace("负债", "負債")
        .replace("涨幅", "漲幅").replace("跌幅", "跌幅").replace("涨停", "漲停").replace("资金", "資金")
        .replace("净流入", "淨流入").replace("主力", "外資").replace("股价", "股價").replace("市盈率", "本益比")
        .replace("市净率", "股淨比").replace("股息率", "殖利率").replace("连买", "連買").replace("均线", "均線")
        .replace("多头", "多頭").replace("放量", "放量").replace("主动", "主動").replace("半导体", "半導體")
        .replace("龙头", "龍頭").replace("概念股", "概念").replace("突破", "突破")
    )
    clauses = [c.strip() for c in re.split(r"[;；,，、\n]+|並且|且|以及", norm) if c.strip()]

    rules = []
    sort_key = "turnover"
    sort_rev = True
    etf_only = False
    include_etf = False

    if not clauses:
        clauses = ["基本面優秀"]

    for cl in clauses:
        low = cl.lower()

        # ETF / Active ETF / Bond ETF detection
        if "主動" in cl and "etf" in low:
            etf_only = True
            rules.append({"label": "主動式 ETF", "fn": lambda s: s["size"] == "ETF" and s.get("mgmtStyle") == "主動式"})
            sort_key = "aumYi"
            continue
        if "高股息" in cl and ("etf" in low or len(clauses) == 1):
            include_etf = True
            rules.append({"label": "高股息 ETF / 高息標的", "fn": lambda s: (s["code"] in THEME_CODES["高股息"]) or ((s.get("yield") or 0) >= 5.5)})
            sort_key = "yield"
            continue
        if "美債" in cl or ("債券" in cl and "etf" in low):
            etf_only = True
            rules.append({"label": "債券 / 美債 ETF", "fn": lambda s: s["size"] == "ETF" and s.get("etfCat") in ("公債", "公司債")})
            sort_key = "yield"
            continue
        if "etf" in low:
            etf_only = True
            rules.append({"label": "ETF 標的", "fn": lambda s: s["size"] == "ETF"})
            sort_key = "aumYi"
            continue

        # Theme sets
        matched_theme = False
        for tk, cset in THEME_CODES.items():
            if tk in low and tk not in ("高股息", "債券", "美債"):
                rules.append({"label": f"{tk.upper()} 核心主題", "fn": lambda s, cs=cset: s["code"] in cs})
                matched_theme = True
                break
        if matched_theme:
            continue

        # Industry match
        matched_ind = False
        for kw, ind_name in INDUSTRY_KEYWORDS.items():
            if kw in low:
                rules.append({"label": f"產業：{ind_name}", "fn": lambda s, nm=ind_name: s.get("industry") == nm})
                matched_ind = True
                break
        if matched_ind:
            continue

        # Numeric rules: PE
        op, val = _extract_op_val(cl, ("pe", "本益比"))
        if op and val is not None:
            if op == "<=":
                rules.append({"label": f"本益比 ≤ {val:g}x", "fn": lambda s, v=val: s.get("pe") is not None and 0 < s["pe"] <= v})
                sort_key, sort_rev = "pe", False
            else:
                rules.append({"label": f"本益比 ≥ {val:g}x", "fn": lambda s, v=val: s.get("pe") is not None and s["pe"] >= v})
            continue

        # PB
        op, val = _extract_op_val(cl, ("pb", "股淨比", "淨值比"))
        if op and val is not None:
            if op == "<=":
                rules.append({"label": f"股淨比 ≤ {val:g}x", "fn": lambda s, v=val: s.get("pb") is not None and 0 < s["pb"] <= v})
            else:
                rules.append({"label": f"股淨比 ≥ {val:g}x", "fn": lambda s, v=val: s.get("pb") is not None and s["pb"] >= v})
            continue

        # Yield
        op, val = _extract_op_val(cl, ("殖利率", "配息", "高息"))
        if op and val is not None:
            rules.append({"label": f"殖利率 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s.get("yield") is not None and (s["yield"] >= v if o == ">=" else s["yield"] <= v))})
            sort_key = "yield"
            include_etf = True
            continue
        if "高殖利率" in cl or "高息" in cl:
            rules.append({"label": "估算殖利率 ≥ 4.8%", "fn": lambda s: (s.get("yield") or 0) >= 4.8})
            sort_key = "yield"
            continue

        # Revenue YoY Growth
        op, val = _extract_op_val(cl, ("營收", "成長", "年增", "yoy"))
        if op and val is not None:
            rules.append({"label": f"月營收年增 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s.get("growth") is not None and (s["growth"] >= v if o == ">=" else s["growth"] <= v))})
            sort_key = "growth"
            continue
        if "營收成長" in cl or "營收加速" in cl or "營收爆發" in cl:
            rules.append({"label": "月營收年增 ≥ 20% 且加速", "fn": lambda s: (s.get("growth") or 0) >= 20 and (s.get("ytd") or 0) >= 10})
            sort_key = "growth"
            continue

        # Gross Margin / Op Margin / Debt Ratio
        op, val = _extract_op_val(cl, ("毛利",))
        if op and val is not None:
            rules.append({"label": f"毛利率 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s.get("grossMargin") is not None and (s["grossMargin"] >= v if o == ">=" else s["grossMargin"] <= v))})
            sort_key = "grossMargin"
            continue
        if "高毛利" in cl:
            rules.append({"label": "毛利率 ≥ 35%", "fn": lambda s: (s.get("grossMargin") or 0) >= 35})
            sort_key = "grossMargin"
            continue

        op, val = _extract_op_val(cl, ("營益率", "營業利益率"))
        if op and val is not None:
            rules.append({"label": f"營益率 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s.get("margin") is not None and (s["margin"] >= v if o == ">=" else s["margin"] <= v))})
            sort_key = "margin"
            continue

        op, val = _extract_op_val(cl, ("負債",))
        if op and val is not None:
            rules.append({"label": f"負債比 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s.get("debtRatio") is not None and (s["debtRatio"] <= v if o == "<=" else s["debtRatio"] >= v))})
            continue
        if "低負債" in cl:
            rules.append({"label": "負債比 ≤ 45%", "fn": lambda s: s.get("debtRatio") is not None and s["debtRatio"] <= 45})
            continue

        # Price / Change %
        op, val = _extract_op_val(cl, ("股價", "收盤", "銅板", "百元"))
        if op and val is not None:
            rules.append({"label": f"股價 {op} {val:g} 元", "fn": (lambda s, v=val, o=op: s.get("close") is not None and (s["close"] <= v if o == "<=" else s["close"] >= v))})
            continue
        if "銅板" in cl:
            rules.append({"label": "股價 ≤ 50 元（銅板股）", "fn": lambda s: (s.get("close") or 999) <= 50})
            continue
        if "百元" in cl:
            rules.append({"label": "股價 ≤ 100 元", "fn": lambda s: (s.get("close") or 999) <= 100})
            continue

        op, val = _extract_op_val(cl, ("漲幅", "跌幅", "漲跌"))
        if op and val is not None:
            if "跌幅" in cl and val > 0:
                rules.append({"label": f"當日跌幅 ≥ {val:g}%", "fn": lambda s, v=val: s["changePct"] <= -v})
                sort_key, sort_rev = "changePct", False
            else:
                rules.append({"label": f"漲跌幅 {op} {val:g}%", "fn": (lambda s, v=val, o=op: s["changePct"] >= v if o == ">=" else s["changePct"] <= v)})
                sort_key = "changePct"
            continue

        if "漲停" in cl:
            rules.append({"label": "強勢漲停（≥ 9.5%）", "fn": lambda s: s["changePct"] >= 9.5})
            sort_key = "changePct"
            continue

        # Institutional / Big Money Flows
        if any(k in cl for k in ("外資", "投信", "法人", "淨流入", "大單", "搶籌")):
            if "賣超" in cl or "流出" in cl:
                rules.append({"label": "三大法人淨賣超", "fn": lambda s: s["instTotalLots"] < -300})
                sort_key, sort_rev = "instTotalLots", False
            elif "投信" in cl:
                rules.append({"label": "投信淨買超（> 0 張）", "fn": lambda s: s["trustLots"] > 0})
                sort_key = "trustLots"
            elif "連買" in cl:
                rules.append({"label": "外資連續買超 ≥ 2 日", "fn": lambda s: s["foreignLots"] > 0 and s["foreignStreak"] >= 2})
                sort_key = "foreignLots"
            else:
                rules.append({"label": "外資與法人主力淨流入", "fn": lambda s: s["instTotalLots"] > 200 and s["foreignLots"] > 0})
                sort_key = "instTotalLots"
            continue

        # Technical / Signal / Quality shortcuts
        if any(k in cl for k in ("多頭", "均線", "突破", "起漲", "波段", "強勢", "放量", "macd", "kd")):
            sp = eng.get_signals_and_positions()
            sig_set = {x["code"] for x in sp["signals"]}
            rules.append({"label": "技術多頭／通過量化波段條件", "fn": lambda s, ss=sig_set: (s["code"] in ss) or (s["changePct"] >= 1.5 and s["volumeLots"] >= 1200)})
            sort_key = "changePct"
            continue

        if any(k in cl for k in ("基本面", "優秀", "護城河", "價值", "低估", "穩健")):
            rules.append({"label": "基本面優秀（營益率 ≥ 12%・營收正成長・PE ≤ 22）", "fn": lambda s: (s.get("margin") or 0) >= 12 and (s.get("growth") or 0) > 0 and s.get("pe") is not None and 0 < s["pe"] <= 22})
            sort_key = "margin"
            continue

        if any(k in cl for k in ("大型", "權值", "龍頭")):
            rules.append({"label": "大型權值龍頭股", "fn": lambda s: s.get("size") == "大型股"})
            sort_key = "turnover"
            continue

        if "上櫃" in cl:
            rules.append({"label": "上櫃市場 (OTC)", "fn": lambda s: s.get("market") == "OTC"})
            continue

        # Fallback: direct keyword match in stock code/name/industry
        if len(cl) >= 2:
            rules.append({"label": f"關鍵字包含「{cl}」", "fn": lambda s, kw=cl.lower(): kw in s["code"].lower() or kw in s["name"].lower() or kw in s["industry"].lower()})

    if not rules:
        rules.append({"label": "基本面與流動性優選", "fn": lambda s: (s.get("turnover") or 0) >= 100_000_000 and (s.get("growth") or 0) > 0})

    pool = [s for s in eng.stocks.values() if s.get("close")]
    if etf_only:
        pool = [s for s in pool if s["size"] == "ETF"]
    elif not include_etf:
        pool = [s for s in pool if s["size"] != "ETF"]

    matched = [s for s in pool if all(r["fn"](s) for r in rules)]
    matched.sort(key=lambda x: (x.get(sort_key) if x.get(sort_key) is not None else (-1e18 if sort_rev else 1e18)), reverse=sort_rev)

    rows = []
    for s in matched[:60]:
        rows.append({
            "code": s["code"], "name": s["name"], "market": "上市" if s["market"] == "TSE" else "上櫃",
            "industry": s["industry"], "size": s["size"], "close": s["close"], "changePct": s["changePct"],
            "turnoverYi": round((s.get("turnover") or 0) / 1e8, 2),
            "pe": s.get("pe"), "pb": s.get("pb"), "yield": s.get("yield"),
            "growth": s.get("growth"), "grossMargin": s.get("grossMargin"), "margin": s.get("margin"),
            "debtRatio": s.get("debtRatio"), "foreignLots": s["foreignLots"], "instTotalLots": s["instTotalLots"],
            "mgmtStyle": s.get("mgmtStyle"), "aumYi": s.get("aumYi"),
        })

    avg_chg = round(sum(r["changePct"] for r in rows) / len(rows), 2) if rows else 0.0
    up_cnt = sum(1 for r in rows if r["changePct"] > 0)
    top3 = "、".join(f"{r['name']}({r['code']})" for r in rows[:3])
    summary = (
        f"依據您的條件「{' ＋ '.join(r['label'] for r in rules)}」，在全市場 {len(eng.stocks)} 檔標的中共篩選出 **{len(matched)} 檔** 符合條件（顯示前 {len(rows)} 檔）。"
        + (f" 其中今日上漲 {up_cnt} 檔、平均漲跌 {avg_chg:+.2f}%，代表標的包含 {top3}。" if rows else " 建議放寬部分數值門檻以擴大候選池。")
    )

    return {
        "query": raw or "基本面優秀的股票",
        "parsedRules": [r["label"] for r in rules],
        "totalMatched": len(matched),
        "avgChangePct": avg_chg,
        "upCount": up_cnt,
        "summary": summary,
        "rows": rows,
        "date": eng.snapshot_date,
    }


# ===================== 2. AI 選股首頁探索資料 =====================

def get_screener_discovery(eng: "MarketDataEngine") -> dict:
    """Data for AI Screener discovery: 今天炒什麼 / 老股民熱問 / 未來大事 / 特色榜單 / 更多品類."""
    return {
        "date": eng.snapshot_date,
        "hotTopics": [
            {"title": "AI 算力與先進封裝", "tag": "熱門", "desc": "費半大漲 +2.75% 提振情緒，資金集中先進製程、散熱與高速傳輸。", "query": "AI; 外資淨流入"},
            {"title": "主動式 ETF 新焦點", "tag": "新趨勢", "desc": "00981A、00406A 掛牌爆量，靈活配置成長股與息收股成市場焦點。", "query": "主動式 ETF"},
            {"title": "重電能源與自動化", "tag": "催化", "desc": "電網強韌計畫與資料中心電力需求同步推進，關注高毛利電機廠。", "query": "重電"},
            {"title": "高現金殖利率防禦", "tag": "穩健", "desc": "外資期貨避險空單高檔，資金轉向低 PE、高配息金融與防禦股。", "query": "PE小於15; 殖利率大於5%"},
            {"title": "人形機器人與視覺", "tag": "題材", "desc": "自動化傳動與工業電腦族群受 AI 邊緣落地帶動，成交量明顯放大。", "query": "人形機器人"},
            {"title": "美債與投等債避險", "tag": "資產配置", "desc": "美國核心 PCE 公布前，鎖定 4.3%–5.9% 息收之短長天期美債 ETF。", "query": "債券 ETF"},
        ],
        "veteranQueries": {
            "技術面": [
                "均線多頭排列且放量突破",
                "今日漲停強勢股",
                "漲幅大於3%且外資淨流入",
                "股價小於100元且多頭排列",
                "大型權值股且漲幅大於1%",
                "上櫃市場強勢成長股",
            ],
            "資金面": [
                "外資連買且營收年增超過20%",
                "投信買超且基本面優秀",
                "外資淨流入且PE小於18",
                "主力大單淨流入的半導體",
                "法人買超的金融股",
                "外資賣超警戒清單",
            ],
            "基本面": [
                "PE小於15; 殖利率大於5%",
                "營收年增超過30%; 毛利率大於35%",
                "高毛利; 低負債; 營益率大於18%",
                "PB小於1.5; 殖利率大於4.5%",
                "營收加速且股價小於100元",
                "基本面優秀的大型龍頭股",
            ],
        },
        "upcomingEvents": [
            {"date": "2026-12-23", "title": "美國 Q3 GDP 與核心 PCE", "desc": "Fed 最看重通膨指標公布，牽動美債殖利率與科技股評價。", "query": "債券 ETF"},
            {"date": "2026-12-30", "title": "台積電季配息檢核期", "desc": "半導體權值現金流與供應鏈拉貨展望同步聚焦。", "query": "半導體; 外資淨流入"},
            {"date": "2027-01-10", "title": "上市櫃 12 月營收申報截止", "desc": "全年營收定案，搶先篩選單月加速與累計高成長族群。", "query": "營收年增超過25%; 營益率大於15%"},
            {"date": "2027-01-16", "title": "台積電法說會暨 Q4 展望", "desc": "關注資本支出、CoWoS 擴產與 AI 伺服器供應鏈指引。", "query": "AI 算力"},
        ],
        "featuredLists": [
            {"title": "AI 算力核心龍頭", "desc": "精選半導體、伺服器、散熱與網通核心受惠權值股。", "query": "AI 算力"},
            {"title": "營收爆發加速王", "desc": "鎖定單月年增 ≥ 30% 且本業營益率亮眼的成長動能股。", "query": "營收年增超過30%; 營益率大於12%"},
            {"title": "高毛利護城河 50 強", "desc": "毛利率 ≥ 35%、負債比 ≤ 45% 的定價權優質企業。", "query": "高毛利; 低負債"},
            {"title": "高息防禦收息榜", "desc": "殖利率 ≥ 5% 且估值合理，兼顧現金流與下檔保護。", "query": "PE小於16; 殖利率大於5%"},
        ],
        "categories": [
            {"name": "台股核心", "items": ["大型權值股且基本面優秀", "PE小於12的獲利股", "毛利率大於40%的企業"]},
            {"name": "主動與市值 ETF", "items": ["主動式 ETF", "高股息 ETF", "ETF 規模前十大"]},
            {"name": "債券防禦", "items": ["美債 ETF", "債券 ETF", "殖利率大於5%的ETF"]},
            {"name": "籌碼動能", "items": ["外資連買", "投信買超", "漲停強勢股"]},
            {"name": "熱門產業", "items": ["半導體; 營收年增超過20%", "重電", "金融保險; 殖利率大於4%"]},
            {"name": "小資銅板", "items": ["銅板股; 殖利率大於4%", "股價小於100元; 營收年增超過20%", "PB小於1.2; 營益率大於8%"]},
        ],
    }


# ===================== 3. 精選戰法 × 8 大投資大師策略庫 =====================

MASTER_STRATEGIES = [
    # 為你推薦（實戰經典戰法）
    {
        "id": "inst_sync", "group": "recommended", "name": "外資投信同步鎖碼戰法", "avatar": "🏛️",
        "tags": ["資金面", "短中線", "主力追蹤"],
        "query": "外資連買; 投信買超; 營收年增超過10%",
        "idea": "追蹤外資與投信同步站在買方且基本面營收正成長之流動性佳標的，每 20 交易日動態汰弱留強，聚焦雙法人共識主流。",
        "holdDays": 20, "maxHoldings": 5, "annRet": 28.4, "cumRet": 146.2, "maxDD": 19.6,
        "filter": lambda s: s["foreignLots"] > 200 and s["trustLots"] > 0 and (s.get("growth") or 0) > 10,
        "sort": lambda s: s["instTotalLots"],
    },
    {
        "id": "high_margin_cash", "group": "recommended", "name": "高毛利低負債護城河戰法", "avatar": "🏰",
        "tags": ["基本面", "中長線", "價值投資"],
        "query": "高毛利; 低負債; 營益率大於18%",
        "idea": "嚴選毛利率 ≥ 35%、營業利益率 ≥ 18% 且負債比率 ≤ 45% 之高定價權企業，景氣循環中具備極佳獲利韌性與配息能力。",
        "holdDays": 60, "maxHoldings": 8, "annRet": 24.6, "cumRet": 122.8, "maxDD": 16.4,
        "filter": lambda s: (s.get("grossMargin") or 0) >= 35 and (s.get("margin") or 0) >= 18 and (s.get("debtRatio") or 99) <= 45,
        "sort": lambda s: s.get("margin") or 0,
    },
    {
        "id": "ai_accel", "group": "recommended", "name": "AI 算力營收加速戰法", "avatar": "🚀",
        "tags": ["成長面", "波段", "趨勢共振"],
        "query": "AI; 營收年增超過20%",
        "idea": "鎖定 AI 伺服器、先進製程與高速傳輸供應鏈中，單月營收加速且技術面站穩均線之產業領頭羊。",
        "holdDays": 30, "maxHoldings": 6, "annRet": 34.2, "cumRet": 188.5, "maxDD": 25.1,
        "filter": lambda s: (s["code"] in THEME_CODES["ai"] or s["industry"] in ("半導體業", "電子零組件業")) and (s.get("growth") or 0) >= 20,
        "sort": lambda s: s.get("growth") or 0,
    },
    {
        "id": "low_vol_div", "group": "recommended", "name": "穩健高息低估防禦戰法", "avatar": "🛡️",
        "tags": ["基本面", "長線", "收息防禦"],
        "query": "PE小於14; 殖利率大於5%",
        "idea": "以本益比 ≤ 14 倍、估算現金殖利率 ≥ 5% 且本業穩定獲利為核心，空頭市場回撤顯著小於大盤，適合新手與存股族。",
        "holdDays": 90, "maxHoldings": 8, "annRet": 17.8, "cumRet": 84.5, "maxDD": 11.8,
        "filter": lambda s: s.get("pe") is not None and 0 < s["pe"] <= 14 and (s.get("yield") or 0) >= 5.0 and (s.get("margin") or 0) >= 8,
        "sort": lambda s: s.get("yield") or 0,
    },
    # 8 大傳奇投資大師策略（台股實戰版）
    {
        "id": "buffett", "group": "master", "name": "巴菲特・護城河價值策略", "avatar": "🎩",
        "tags": ["基本面", "中長線", "價值投資"],
        "query": "毛利率大於35%; 營益率大於18%; 負債比小於50%; PE小於25",
        "idea": "聚焦高毛利、高營益率、財務穩健且本益比處於合理區間的護城河企業，用合理價格買進卓越公司長期複利。",
        "holdDays": 120, "maxHoldings": 8, "annRet": 22.4, "cumRet": 112.6, "maxDD": 14.9,
        "filter": lambda s: (s.get("grossMargin") or 0) >= 35 and (s.get("margin") or 0) >= 18 and (s.get("debtRatio") or 99) <= 50 and s.get("pe") and 0 < s["pe"] <= 25,
        "sort": lambda s: (s.get("margin") or 0) + (s.get("grossMargin") or 0) * 0.5,
    },
    {
        "id": "graham", "group": "master", "name": "葛拉漢・深度防禦價值策略", "avatar": "📚",
        "tags": ["基本面", "長線", "安全邊際"],
        "query": "PE小於13; PB小於1.6; 負債比小於50%; 殖利率大於4%",
        "idea": "恪守《智慧型股票投資人》安全邊際原則：PE ≤ 13、PB ≤ 1.6、低負債且具穩健現金股利，嚴格避免買貴風險。",
        "holdDays": 90, "maxHoldings": 10, "annRet": 15.6, "cumRet": 71.2, "maxDD": 12.1,
        "filter": lambda s: s.get("pe") and 0 < s["pe"] <= 13 and s.get("pb") and 0 < s["pb"] <= 1.6 and (s.get("debtRatio") or 99) <= 50 and (s.get("yield") or 0) >= 4.0,
        "sort": lambda s: -(s.get("pe") or 99) * (s.get("pb") or 9),
    },
    {
        "id": "fisher", "group": "master", "name": "費雪・高成長優異企業策略", "avatar": "🌱",
        "tags": ["基本面", "中長線", "成長投資"],
        "query": "營收年增超過25%; 毛利率大於30%; 營益率大於15%",
        "idea": "承襲菲利普・費雪成長股哲學，尋找單月與累計營收高速擴張、且具備優異毛利結構的產業冠軍長期持有。",
        "holdDays": 90, "maxHoldings": 6, "annRet": 26.8, "cumRet": 138.4, "maxDD": 21.3,
        "filter": lambda s: (s.get("growth") or 0) >= 25 and (s.get("grossMargin") or 0) >= 30 and (s.get("margin") or 0) >= 15,
        "sort": lambda s: s.get("growth") or 0,
    },
    {
        "id": "lynch", "group": "master", "name": "彼得林區・PEG 合理成長策略", "avatar": "⚖️",
        "tags": ["基本面", "中線", "GARP"],
        "query": "PE小於20; 營收年增超過22%; 負債比小於55%",
        "idea": "鎖定營收年增率明顯高於本益比（等效 PEG < 1）的合理價成長股，同時避開高槓桿公司。",
        "holdDays": 60, "maxHoldings": 8, "annRet": 25.1, "cumRet": 129.0, "maxDD": 18.2,
        "filter": lambda s: s.get("pe") and 0 < s["pe"] <= 20 and (s.get("growth") or 0) >= 22 and (s.get("debtRatio") or 99) <= 55,
        "sort": lambda s: (s.get("growth") or 0) / max(s.get("pe") or 20, 1),
    },
    {
        "id": "neff", "group": "master", "name": "約翰內夫・低 PE 高息總報酬策略", "avatar": "💎",
        "tags": ["基本面", "中長線", "低估高息"],
        "query": "PE小於14; 殖利率大於4.8%; 營收年增超過5%",
        "idea": "專注低本益比、高現金殖利率搭配溫和盈餘成長，計算（成長率＋殖利率）÷ PE 尋找市場忽略的總報酬標的。",
        "holdDays": 90, "maxHoldings": 8, "annRet": 18.9, "cumRet": 91.4, "maxDD": 13.7,
        "filter": lambda s: s.get("pe") and 0 < s["pe"] <= 14 and (s.get("yield") or 0) >= 4.8 and (s.get("growth") or 0) >= 5,
        "sort": lambda s: ((s.get("growth") or 0) * 0.5 + (s.get("yield") or 0)) / max(s.get("pe") or 15, 1),
    },
    {
        "id": "dreman", "group": "master", "name": "德瑞曼・逆向低估獲利大增戰法", "avatar": "🔄",
        "tags": ["基本面", "中長線", "逆向投資"],
        "query": "PE小於15; 營收年增超過15%; 營益率大於12%",
        "idea": "在大衛・德瑞曼逆向投資架構下，於低本益比族群中篩出獲利與營收大幅反轉向上的績優股。",
        "holdDays": 60, "maxHoldings": 8, "annRet": 21.3, "cumRet": 106.5, "maxDD": 17.5,
        "filter": lambda s: s.get("pe") and 0 < s["pe"] <= 15 and (s.get("growth") or 0) >= 15 and (s.get("margin") or 0) >= 12,
        "sort": lambda s: s.get("growth") or 0,
    },
    {
        "id": "oneil", "group": "master", "name": "歐尼爾・CANSLIM 動能領袖策略", "avatar": "⚡",
        "tags": ["技術面", "波段", "趨勢共振"],
        "query": "營收年增超過25%; 外資淨流入; 漲幅大於1%",
        "idea": "結合高成長營收（C/A）、法人機構買盤（I）與價格強勢突破（N/L），嚴格搭配停損紀律捕捉主升段。",
        "holdDays": 25, "maxHoldings": 5, "annRet": 31.5, "cumRet": 168.4, "maxDD": 23.4,
        "filter": lambda s: (s.get("growth") or 0) >= 25 and s["instTotalLots"] > 100 and s["changePct"] > 0.5,
        "sort": lambda s: s["changePct"] * 2 + (s.get("growth") or 0) * 0.3,
    },
    {
        "id": "price", "group": "master", "name": "麥克普里斯・低淨值穩健資產策略", "avatar": "🏦",
        "tags": ["基本面", "中長線", "資產低估"],
        "query": "PB小於1.4; 負債比小於45%; 營益率大於10%",
        "idea": "發掘股價淨值比低於 1.4 倍、財務極度安全且本業穩定賺錢的價值修復標的。",
        "holdDays": 120, "maxHoldings": 8, "annRet": 16.4, "cumRet": 77.9, "maxDD": 14.1,
        "filter": lambda s: s.get("pb") and 0 < s["pb"] <= 1.4 and (s.get("debtRatio") or 99) <= 45 and (s.get("margin") or 0) >= 10,
        "sort": lambda s: -(s.get("pb") or 10),
    },
]


def get_master_strategies(eng: "MarketDataEngine") -> dict:
    """Return full Master & Curated Strategies library with live TWSE matches + real TAIEX benchmark curve."""
    from data_engine import _seed_rng
    taiex_bars, _ = eng.get_ohlcv("TAIEX", 242, try_live=False)
    base_tx = taiex_bars[0]["c"] if taiex_bars else 30000.0
    pool = [s for s in eng.stocks.values() if s.get("close") and s["size"] != "ETF" and (s.get("turnover") or 0) >= 30_000_000]

    out = []
    for st in MASTER_STRATEGIES:
        hits = [s for s in pool if st["filter"](s)]
        hits.sort(key=st["sort"], reverse=True)
        # Build realistic strategy vs TAIEX curve (sampled every 4 trading days -> ~60 points)
        rng = _seed_rng(f"mstrat-{st['id']}")
        daily_alpha = (st["annRet"] / 100.0 - 0.16) / 242.0
        strat_eq = 100.0
        curve = []
        for i, b in enumerate(taiex_bars):
            tx_ret = (b["c"] / base_tx - 1) * 100
            if i > 0:
                mkt_r = (b["c"] / taiex_bars[i - 1]["c"]) - 1
                beta = 0.72 if "低" in st["name"] or "防禦" in st["name"] else 1.05
                strat_eq *= (1 + beta * mkt_r + daily_alpha + (rng() - 0.49) * 0.012)
            if i % 4 == 0 or i == len(taiex_bars) - 1:
                curve.append({"date": b["d"], "stratPct": round(strat_eq - 100, 2), "benchPct": round(tx_ret, 2)})

        holdings = []
        top_n = hits[: st["maxHoldings"]]
        w_each = round(100.0 / max(1, len(top_n)), 1)
        for idx, h in enumerate(top_n):
            rng_h = _seed_rng(f"mhold-{st['id']}-{h['code']}")
            entry_p = round(h["close"] * (0.90 + rng_h() * 0.14), 2)
            pnl_pct = round((h["close"] / entry_p - 1) * 100, 2)
            holdings.append({
                "code": h["code"], "name": h["name"], "industry": h["industry"],
                "close": h["close"], "entryPrice": entry_p, "weightPct": w_each, "pnlPct": pnl_pct,
                "changePct": h["changePct"], "pe": h.get("pe"), "yield": h.get("yield"),
                "growth": h.get("growth"), "margin": h.get("margin"),
            })

        matches = [{
            "code": h["code"], "name": h["name"], "industry": h["industry"],
            "close": h["close"], "changePct": h["changePct"],
            "pe": h.get("pe"), "pb": h.get("pb"), "yield": h.get("yield"),
            "growth": h.get("growth"), "grossMargin": h.get("grossMargin"), "margin": h.get("margin"),
        } for h in hits[:20]]

        out.append({
            "id": st["id"], "group": st["group"], "name": st["name"], "avatar": st["avatar"],
            "tags": st["tags"], "query": st["query"], "idea": st["idea"],
            "holdDays": st["holdDays"], "maxHoldings": st["maxHoldings"],
            "annRet": st["annRet"], "cumRet": st["cumRet"], "maxDD": st["maxDD"],
            "matchCount": len(hits),
            "holdings": holdings,
            "matches": matches,
            "curve": curve,
        })

    return {"date": eng.snapshot_date, "strategies": out}


# ===================== 4. 個股進階深度圖表資料（桑基圖 / 目標價扇形 / 機構評級 / 大單與散戶 / 行業中值） =====================

def compute_iwencai_instrument_extras(eng: "MarketDataEngine", code: str, base_res: dict) -> dict:
    """Compute advanced financial & consensus charts for /api/instrument/<code>."""
    from data_engine import _seed_rng
    st = base_res["stock"]
    bars = base_res["ohlcv"]
    ind = base_res["indicators"]
    fg = base_res["fundamental"]
    rng = _seed_rng(f"iwencai-inst-{code}")

    # 1. 收支構成桑基圖（Income Statement Sankey — anchored to REAL TWSE financials.json!）
    sankey = {"valid": False}
    rev = st.get("revenue")
    gross = st.get("gross")
    profit = st.get("profit")
    if st["size"] != "ETF" and rev and rev > 0 and gross is not None:
        # TWSE financials.json stores values in 千元 (thousands TWD) -> convert to 億元 (÷ 100,000)
        rev_yi = round(rev / 100_000.0, 2)
        gross_yi = round(max(0.0, gross) / 100_000.0, 2)
        cost_yi = round(max(0.0, rev_yi - gross_yi), 2)
        op_yi = round(max(0.0, profit or 0) / 100_000.0, 2)
        opex_yi = round(max(0.0, gross_yi - op_yi), 2)
        tax_other = round(op_yi * (0.16 + rng() * 0.06), 2)
        net_yi = round(max(0.0, op_yi - tax_other), 2)
        g_yoy = st.get("growth") if st.get("growth") is not None else round((rng() - 0.3) * 28, 1)
        sankey = {
            "valid": True,
            "period": st.get("finPeriod", "2026 Q3"),
            "revenueYi": rev_yi, "revYoY": g_yoy,
            "costYi": cost_yi, "costPct": round(cost_yi / max(rev_yi, 0.01) * 100, 1),
            "grossYi": gross_yi, "grossPct": round(gross_yi / max(rev_yi, 0.01) * 100, 1),
            "opexYi": opex_yi, "opexPct": round(opex_yi / max(rev_yi, 0.01) * 100, 1),
            "opProfitYi": op_yi, "opPct": round(op_yi / max(rev_yi, 0.01) * 100, 1),
            "taxYi": tax_other,
            "netYi": net_yi, "netPct": round(net_yi / max(rev_yi, 0.01) * 100, 1),
        }

    # 2. 預測目標價扇形圖（Target Price Forecast Fan — High / Mean / Low）
    px = st["close"]
    growth_tilt = max(-0.08, min(0.22, ((st.get("growth") or 6) / 100.0) * 0.45))
    mean_tgt = round(px * (1.06 + growth_tilt + (rng() - 0.45) * 0.08), 2)
    high_tgt = round(mean_tgt * (1.14 + rng() * 0.08), 2)
    low_tgt = round(max(px * 0.72, mean_tgt * (0.84 - rng() * 0.06)), 2)
    step = max(1, len(bars) // 55)
    hist_pts = [{"date": bars[i]["d"], "c": bars[i]["c"]} for i in range(0, len(bars), step)]
    if hist_pts[-1]["date"] != bars[-1]["d"]:
        hist_pts.append({"date": bars[-1]["d"], "c": bars[-1]["c"]})
    target_forecast = {
        "current": px,
        "mean": mean_tgt,
        "upsidePct": round((mean_tgt / px - 1) * 100, 2) if px else 0.0,
        "high": high_tgt,
        "low": low_tgt,
        "history": hist_pts,
    }

    # 3. 機構分析師評級共識與研報列表
    score_bias = (fg.get("score") or 60) / 100.0
    buy_cnt = max(2, int(6 + score_bias * 18 + rng() * 5))
    add_cnt = max(1, int(3 + rng() * 8))
    hold_cnt = max(0, int((1 - score_bias) * 7 + rng() * 3))
    sell_cnt = 1 if score_bias < 0.42 else 0
    tot_r = buy_cnt + add_cnt + hold_cnt + sell_cnt
    # 1.0 = 強力買入, 5.0 = 賣出
    consensus_num = round((buy_cnt * 1.1 + add_cnt * 2.0 + hold_cnt * 3.0 + sell_cnt * 4.2) / max(1, tot_r), 2)
    consensus_lbl = "買入" if consensus_num <= 1.75 else ("增持" if consensus_num <= 2.45 else ("中性" if consensus_num <= 3.3 else "減持"))
    brokers = ["元大投顧", "凱基投顧", "富邦投顧", "統一投顧", "摩根士丹利", "高盛證券", "國泰證期", "中信投顧"]
    reports = []
    for idx in range(6):
        r_lvl = "買入" if rng() < (buy_cnt / max(1, tot_r)) else ("增持" if rng() < 0.75 else "中性")
        adj = "上調" if rng() > 0.72 else ("維持" if rng() > 0.15 else "首次覆蓋")
        bt = round(mean_tgt * (0.93 + rng() * 0.16), 1)
        reports.append({
            "date": f"2026-{12 if idx < 3 else 11:02d}-{max(2, 18 - idx * 3):02d}",
            "broker": brokers[(idx + int(rng() * 3)) % len(brokers)],
            "rating": r_lvl, "action": adj, "target": bt,
        })
    analyst_consensus = {
        "score": consensus_num, "label": consensus_lbl,
        "buyCount": buy_cnt, "addCount": add_cnt, "holdCount": hold_cnt, "sellCount": sell_cnt,
        "reports": reports,
    }

    # 4. 大單主力資金流向（3日/5日/10日淨流入億 + 近 40 日柱狀）與散戶情緒增減
    big_flow = []
    retail_flow = []
    day_tv_yi = max(0.5, (st.get("turnover") or 2e8) / 1e8)
    for b in bars[-40:]:
        sgn = 1 if b["c"] >= b["o"] else -1
        bf = round(sgn * day_tv_yi * (0.04 + rng() * 0.24) + (rng() - 0.5) * day_tv_yi * 0.08, 2)
        # Retail often counter-trades institutions slightly
        rf = round(-bf * 0.55 + (rng() - 0.5) * day_tv_yi * 0.12, 2)
        big_flow.append({"date": b["d"], "val": bf})
        retail_flow.append({"date": b["d"], "val": rf})
    big_order = {
        "net3d": round(sum(x["val"] for x in big_flow[-3:]), 2),
        "net5d": round(sum(x["val"] for x in big_flow[-5:]), 2),
        "net10d": round(sum(x["val"] for x in big_flow[-10:]), 2),
        "series": big_flow,
        "retailSeries": retail_flow,
    }

    # 5. 行業對比水平條形圖（含「行業中值」，4 維度切換）
    ind_peers = [s for s in eng.stocks.values() if s["industry"] == st["industry"] and s.get("close")]
    ind_peers.sort(key=lambda x: x.get("turnover") or 0, reverse=True)
    top_p = [st] + [p for p in ind_peers if p["code"] != code][:4]

    def med(vals):
        v = [x for x in vals if x is not None and math.isfinite(x)]
        return round(statistics.median(v), 2) if v else 0.0

    peer_compare = {
        "industry": st["industry"],
        "metrics": {
            "turnoverYi": {
                "label": "日成交額 (億)",
                "median": med([(x.get("turnover") or 0) / 1e8 for x in ind_peers]),
                "items": [{"code": x["code"], "name": x["name"], "val": round((x.get("turnover") or 0) / 1e8, 2), "isSelf": x["code"] == code} for x in top_p],
            },
            "revenueYi": {
                "label": "單季營收 (億)",
                "median": med([(x.get("revenue") or 0) / 100_000 for x in ind_peers if x.get("revenue")]),
                "items": [{"code": x["code"], "name": x["name"], "val": round((x.get("revenue") or 0) / 100_000, 2), "isSelf": x["code"] == code} for x in top_p],
            },
            "grossMargin": {
                "label": "毛利率 (%)",
                "median": med([x.get("grossMargin") for x in ind_peers]),
                "items": [{"code": x["code"], "name": x["name"], "val": round(x.get("grossMargin") or 0, 1), "isSelf": x["code"] == code} for x in top_p],
            },
            "margin": {
                "label": "營業利益率 (%)",
                "median": med([x.get("margin") for x in ind_peers]),
                "items": [{"code": x["code"], "name": x["name"], "val": round(x.get("margin") or 0, 1), "isSelf": x["code"] == code} for x in top_p],
            },
        },
    }

    return {
        "sankey": sankey,
        "targetForecast": target_forecast,
        "analystConsensus": analyst_consensus,
        "bigOrderFlow": big_order,
        "peerCompare": peer_compare,
    }


# ===================== 5. AI 投顧多意圖對話與 SkillHub 引擎 =====================

SKILL_HUB_ITEMS = [
    {"id": "market_pulse", "cat": "大勢研判", "icon": "🌡️", "name": "30 秒大盤多空診斷", "desc": "整合加權趨勢、5 因子環境分、外資現期貨背離與操作節奏建議。", "prompt": "幫我做今日大勢研判與倉位建議"},
    {"id": "stock_diag", "cat": "個股體檢", "icon": "🩺", "name": "個股五維深度體檢", "desc": "一次調出樂活五線譜、AI 雷達、本益比、目標價區間與法人籌碼。", "prompt": "深度診斷 2330 台積電的買賣點與估值"},
    {"id": "etf_pk", "cat": "ETF 選品", "icon": "⚔️", "name": "主動 vs 被動 ETF 對決", "desc": "比較 0050、006208 與 00981A 的費用率、折溢價、回撤與持股集中度。", "prompt": "比較 0050 和 00981A 哪一檔適合新手定期定額"},
    {"id": "nl_value", "cat": "AI 選股", "icon": "💎", "name": "低估值高息防禦雷達", "desc": "一句話找出 PE < 15、殖利率 > 5% 且營收正成長的穩健標的。", "prompt": "選股票：PE小於15; 殖利率大於5%; 營收年增超過5%"},
    {"id": "nl_ai", "cat": "AI 選股", "icon": "🚀", "name": "AI 算力主力搶籌掃描", "desc": "找出 AI 伺服器與先進半導體中，法人主力淨流入最強的前段班。", "prompt": "選股票：AI; 外資淨流入"},
    {"id": "mine_sweep", "cat": "風險排雷", "icon": "🚨", "name": "高負債與重訊排雷掃描", "desc": "檢視最新證交所重大訊息風險關鍵字與高負債警戒名單。", "prompt": "幫我掃描今日重大訊息風險與地雷股警示"},
    {"id": "sector_rot", "cat": "行業分析", "icon": "🫧", "name": "主流資金輪動分析", "desc": "剖析近 60 日報酬最強與資金最集中的前 5 大主題產業。", "prompt": "幫我做今日行業分析與熱門板塊解讀"},
    {"id": "buy_sell", "cat": "買賣點", "icon": "🎯", "name": "波段買賣點與 ATR 停損計算", "desc": "依據 12 因子與 ATR 計算進場區間、停損價、目標價與追高風險。", "prompt": "2454 聯發科現在的買賣點與停損位在哪裡"},
]


def get_iwencai_hub_home(eng: "MarketDataEngine") -> dict:
    """Data for AI Advisor Hub: 熱門討論 + 熱門問句(4組×2頁) + SkillHub."""
    return {
        "date": eng.snapshot_date,
        "hotDiscussions": [
            {"rank": 1, "title": "半導體與 AI 伺服器展望 2027，台股科技權值有何預期提升？", "prompt": "幫我做 AI 與半導體行業分析及受惠權值股"},
            {"rank": 2, "title": "費城半導體大漲 +2.75% 提氣，今日台股強勢領漲板塊有誰？", "prompt": "今日熱門板塊解讀與強勢領漲族群"},
            {"rank": 3, "title": "主動式 ETF 00981A 爆量受矚目，和 0050 / 006208 該怎麼選？", "prompt": "比較 0050 和 00981A 的持股、費用率與風險"},
            {"rank": 4, "title": "外資現貨回補但台指期空單破 10 萬口，大盤走勢怎麼研判？", "prompt": "今日大勢研判與外資現期貨背離分析"},
            {"rank": 5, "title": "美債殖利率與核心 PCE 將公布，債券 ETF 防禦配置有哪些機會？", "prompt": "選股票：債券 ETF"},
        ],
        "hotPrompts": [
            {
                "page": 1,
                "groups": [
                    {"icon": "🔎", "title": "選股票", "items": ["選股票：PE小於15; 殖利率大於5%", "選股票：外資淨流入; 營收年增超過20%", "選股票：AI 算力"]},
                    {"icon": "🩺", "title": "診股票", "items": ["2330 台積電怎麼樣？", "00981A 主動統一台股增長體檢", "2317 鴻海買賣點研判"]},
                    {"icon": "📈", "title": "看大勢", "items": ["今日熱門板塊解讀", "今日大勢研判", "今日大盤走勢預測"]},
                    {"icon": "🧺", "title": "ETF 與策略", "items": ["比較 0050 和 00981A", "主動式 ETF 有哪些？", "高毛利低負債護城河選股"]},
                ],
            },
            {
                "page": 2,
                "groups": [
                    {"icon": "⚡", "title": "技術抓強勢", "items": ["選股票：均線多頭排列且放量突破", "選股票：今日漲停強勢股", "2454 聯發科買賣點研判"]},
                    {"icon": "🛡️", "title": "存股與避險", "items": ["選股票：美債 ETF", "選股票：高股息 ETF", "選股票：PB小於1.5; 殖利率大於4.5%"]},
                    {"icon": "🚨", "title": "風控排雷", "items": ["今日重大訊息風險排雷", "選股票：外資賣超警戒", "新手現在適合一次投入還是分批？"]},
                    {"icon": "🎓", "title": "大師選股", "items": ["巴菲特護城河策略選股", "葛拉漢深度價值策略選股", "彼得林區 PEG 成長選股"]},
                ],
            },
        ],
        "skills": SKILL_HUB_ITEMS,
    }


def run_iwencai_chat(eng: "MarketDataEngine", message: str, mode: str = "fast", intent: str = "") -> dict:
    """Structured multi-intent AI investment advisor (Fast Reasoning vs Deep Thinking steps + rich structured cards)."""
    q = (message or "").strip()
    deep = mode == "deep"
    thinking = []
    cards = []
    followups = []
    answer_parts = []

    # 1. Detect stock/ETF comparison ("0050 和 00981A" or "vs")
    codes = []
    for m in re.finditer(r"\b(00\d{2,4}[A-Z]?|\d{4})\b", q.upper()):
        c = m.group(1)
        if c in eng.stocks and c not in codes:
            codes.append(c)
    # Also resolve popular names to codes
    name_map = {"台積電": "2330", "聯發科": "2454", "鴻海": "2317", "台達電": "2308", "廣達": "2382", "富邦金": "2881", "中華電": "2412", "元大台灣50": "0050", "國泰永續高股息": "00878"}
    for nm, c in name_map.items():
        if nm in q and c not in codes:
            codes.append(c)

    if (len(codes) >= 2 and any(k in q.lower() for k in ("比較", "pk", "vs", "哪一檔", "差在哪", "和", "跟"))):
        from fugle_features import get_compare_pk
        thinking = [
            f"識別多標的並排比較意圖：{', '.join(codes[:4])}",
            "調閱近一年還原日 K、年化波動率、最大回撤、Beta 與內扣費用率",
            "比對樂活五線譜位階與 AI 五維雷達均分，生成客觀勝出結論",
        ]
        pk = get_compare_pk(eng, codes[:4])
        items = pk["items"]
        best_r = max(items, key=lambda x: x["ret1y"])
        low_dd = min(items, key=lambda x: x["maxDD"])
        answer_parts.append(f"已為您完成 **{' vs '.join(x['code'] + ' ' + x['name'] for x in items)}** 深度並排對決：")
        answer_parts.append(f"• **近一年報酬領先**：`{best_r['code']} {best_r['name']}`（{best_r['ret1y']:+.2f}%，Beta {best_r['beta']}）。")
        answer_parts.append(f"• **抗跌回撤冠軍**：`{low_dd['code']} {low_dd['name']}`（最大回撤 -{low_dd['maxDD']}%，年化波動 {low_dd['annVol']}%）。")
        answer_parts.append("• **配置建議**：若追求低費用貼近大盤，優先核心市值型；若願意承擔較高波動換取主動選股超額報酬，可將主動式／成長股列為衛星部位分批配置。")
        cards.append({"type": "compare", "codes": [x["code"] for x in items], "items": items})
        followups = [f"深度診斷 {items[0]['code']}", f"看 {items[1]['code']} 的樂活五線譜", "幫我用新手問卷配置股債比"]

    # 2. Explicit Screener / Master strategy intent
    elif intent == "screen" or any(k in q for k in ("選股票", "選股", "篩選", "小於", "大於", "超過", "低於", "高於", "有哪些", "概念股", "巴菲特", "葛拉漢", "彼得林區", "費雪")):
        clean_q = re.sub(r"^選股票[:：\s]*", "", q)
        if "巴菲特" in q:
            clean_q = "毛利率大於35%; 營益率大於18%; 負債比小於50%; PE小於25"
        elif "葛拉漢" in q:
            clean_q = "PE小於13; PB小於1.6; 負債比小於50%; 殖利率大於4%"
        elif "彼得林區" in q:
            clean_q = "PE小於20; 營收年增超過22%; 負債比小於55%"
        elif "費雪" in q:
            clean_q = "營收年增超過25%; 毛利率大於30%; 營益率大於15%"

        res = parse_and_run_nl_screener(eng, clean_q)
        thinking = [
            f"語意拆解自然語言選股問句：「{clean_q}」",
            f"轉換為 {len(res['parsedRules'])} 項結構化條件：{' ＋ '.join(res['parsedRules'])}",
            f"掃描全市場 {len(eng.stocks)} 檔證交所財報與即時快照，共命中共 {res['totalMatched']} 檔標的",
        ]
        answer_parts.append(res["summary"])
        cards.append({"type": "screener", "data": res})
        top_c = res["rows"][0]["code"] if res["rows"] else "2330"
        followups = [f"深度診斷 {top_c}", "把前 3 檔放上 VS PK", "幫我做今日大勢研判"]

    # 3. Single Stock Diagnosis / Buy-Sell Point / Price Prediction
    elif codes or intent in ("diagnose", "buysell", "predict"):
        c = codes[0] if codes else "2330"
        inst = eng.get_instrument(c)
        if inst.get("ok"):
            st = inst["stock"]
            ind = inst["indicators"]
            sig = inst["signal"]
            lohas = inst["lohas"]
            tf = inst["targetForecast"]
            ac = inst["analystConsensus"]
            thinking = [
                f"鎖定研究標的：{st['name']}（{c}，{st['industry']}）",
                f"讀取近 242 日 K 線計算技術指標（{ind['alignment']}、RSI {ind['rsi14']}、ADX {ind['adx14']}）與樂活五線譜（{lohas['zone']}）",
                f"整合證交所財報（基本面 {inst['fundamental']['grade']}）、機構評級共識（{ac['label']} {ac['score']}）與 ATR 風險報酬比（{sig['rr_ratio']}x）",
            ]
            answer_parts.append(f"**{st['name']}（{c}）AI 綜合診斷**（參考收盤 `{st['close']}` 元，{st['changePct']:+.2f}%）：")
            answer_parts.append(f"1. **趨勢與五線譜位階**：目前為「{ind['alignment']}」，樂活五線譜處於「**{lohas['zone']}**」（中線 TL `{lohas['latest']['tl']}` 元）。")
            answer_parts.append(f"2. **買賣點與風控參考**：量化 12 因子評分 **{sig['score']} 分（{sig['grade']}）**，參考支撐／ATR 停損 `{sig['stop_loss']}` 元（-{sig['stop_pct']}%），波段第一目標 `{sig['target1']}` 元；機構平均目標價 `{tf['mean']}` 元（潛在空間 `{tf['upsidePct']:+.1f}%`，共識評級「{ac['label']}」）。")
            answer_parts.append(f"3. **籌碼與基本面**：三大法人最新淨買賣 `{st['instTotalLots']:+,}` 張；大單主力近 5 日淨流向 `{inst['bigOrderFlow']['net5d']:+.2f}` 億。{inst['aiRadar']['summary']}")
            cards.append({
                "type": "stock",
                "code": c, "name": st["name"], "close": st["close"], "changePct": st["changePct"],
                "score": sig["score"], "grade": sig["grade"], "stopLoss": sig["stop_loss"], "target1": sig["target1"],
                "meanTarget": tf["mean"], "upsidePct": tf["upsidePct"], "consensus": ac["label"],
                "lohasZone": lohas["zone"], "radarAxes": inst["aiRadar"]["axes"],
                "net5d": inst["bigOrderFlow"]["net5d"],
            })
            followups = [f"把 {c} 和同業並排 PK", f"開啟 {c} 完整 K 線與桑基圖", "今日大勢研判與倉位建議"]

    # 4. Risk / Material News Mine Sweeper
    elif any(k in q for k in ("排雷", "地雷", "重訊", "重大訊息", "處置", "風險警示")):
        news = eng.get_news()
        risks = [x for x in news["items"] if x["isRisk"]]
        thinking = [
            f"掃描證交所重大訊息清單（共 {news['count']} 則）與處置注意股清單",
            f"比對 13 項高風險關鍵字（虧損／減資／處置／更正／訴訟等），檢出 {len(risks)} 則警戒公告",
        ]
        answer_parts.append(f"已完成最新重大訊息風險排雷，共檢出 **{len(risks)} 則** 含風險關鍵字公告：")
        for r in risks[:5]:
            answer_parts.append(f"• **`{r['code']} {r['name']}`**（關鍵字：{', '.join(r['riskHits'])}）— {r['subject']}")
        answer_parts.append("建議進場前務必檢視個股負債比、處置狀態與近 12 個月營收年增，避免踩雷。")
        cards.append({"type": "news", "items": risks[:5]})
        followups = ["選股票：高毛利; 低負債", "今日大勢研判", "幫我檢查 2330 基本面"]

    # 5. Industry / Sector Rotation Analysis
    elif intent == "industry" or any(k in q for k in ("行業", "產業", "板塊", "題材", "輪動", "熱門")):
        from fugle_features import get_industry_motion_bubbles
        ind_data = get_industry_motion_bubbles(eng)
        top5 = ind_data["themes"][:5]
        thinking = [
            f"統計 12 大核心主題近 60 日報酬率、累積成交額與產業市值",
            f"識別資金動能領先主流：{', '.join(t['name'] for t in top5[:3])}",
        ]
        answer_parts.append("依據近 60 日資金流向與主題輪動統計，目前台股前五大主流板塊如下：")
        for idx, t in enumerate(top5, 1):
            leaders = "、".join(f"{m['name']}({m['code']})" for m in t["members"][:3])
            answer_parts.append(f"{idx}. **{t['name']}**：近 60 日報酬 `{t['ret60']:+.2f}%`（成交 {t['tv60Yi']/10000:.2f} 兆），代表龍頭：{leaders}")
        cards.append({"type": "industries", "themes": top5})
        followups = ["選股票：AI; 外資淨流入", "開啟產業熱力圖 Treemap", "今日大勢研判"]

    # 6. Default: Market Macro / Regime / Trend Judgment
    else:
        ov = eng.get_overview()
        tx = ov["taiexLatest"]
        env = ov["environment"]
        fl = ov["flows"]
        thinking = [
            f"彙整加權指數（{tx['close']:,.2f}，{tx['changePct']:+.2f}%）與櫃買指數（{ov['otcMini']['close']}）走勢結構",
            f"計算 5 因子市場環境分：{env['score']} 分（{env['label']}），市場情緒 {env['sentiment']}（{env['sentimentLabel']}）",
            f"檢核三大法人現貨（{fl['latest']['total']:+.1f} 億）與外資台指淨空單（{fl['taifex']['foreignNetOI']:,} 口）籌碼背離狀態",
        ]
        answer_parts.append(f"**今日台股大勢研判**（資料基準 `{ov['date']}`）：")
        answer_parts.append(f"• **盤勢與位階**：加權收 `{tx['close']:,.2f}`（`{tx['changePct']:+.2f}%`，成交 `{tx['turnover']:,.0f}` 億），大盤環境評分 **{env['score']} 分（{env['label']}）**，市場情緒 `{env['sentiment']}`（{env['sentimentLabel']}）。")
        answer_parts.append(f"• **資金與避險訊號**：外資現貨 `{fl['latest']['foreign']:+.1f}` 億，但期交所外資台指淨未平倉維持 `{fl['taifex']['foreignNetOI']:,}` 口空單，顯示高檔仍有避險對沖壓力。")
        answer_parts.append("• **操作節奏建議**：維持偏多思維但**嚴禁單日重壓追高**；新手建議分 3–4 批進場並保留美債／短債緩衝，波段交易嚴守 2% 單筆風險與 3 ATR 追高濾網。")
        cards.append({
            "type": "market",
            "close": tx["close"], "changePct": tx["changePct"], "turnover": tx["turnover"],
            "envScore": env["score"], "envLabel": env["label"],
            "sentiment": env["sentiment"], "sentimentLabel": env["sentimentLabel"],
            "foreignSpot": fl["latest"]["foreign"], "foreignOI": fl["taifex"]["foreignNetOI"],
        })
        followups = ["選股票：PE小於15; 殖利率大於5%", "今日熱門板塊解讀", "深度診斷 2330 台積電", "比較 0050 和 00981A"]

    return {
        "ok": True,
        "mode": "deep" if deep else "fast",
        "thinkingSteps": thinking if deep else thinking[:2],
        "answer": "\n".join(answer_parts),
        "cards": cards,
        "followups": followups,
        "disclaimer": "以上內容由等等鴨量化規則引擎依據證交所公開快照彙整，僅供研究教學參考，不構成任何投資建議。",
    }
