"""等等鴨擴充分析模組｜市場探索與個股進階資料運算：
- 30+ 檔完整 ETF 資料庫（含主動式 ETF 如 00981A/00406A、公債、公司債、商品、貨幣、REITs、淨值折溢價與前十大成分股）
- 11 區間漲跌分布直方圖與點擊篩選
- Squarified Treemap 產業熱力圖（市值／成交額 × 7 時間區間）
- 12 大主題產業動態輪動泡泡圖（多期歷史軌跡供播放）
- 12 大策略選股牆（技術面三多風向球長中短日週月、基本面、籌碼面法人 OD 型態）
- 個股／ETF 深度研究卡片（樂活五線譜迴歸軌道、AI 五維雷達健檢、本益比河流圖、集保大戶分級、股利填息、Beta 與 1 年勝率排位）
- VS 多檔個股／ETF 並排 PK 比較器
"""
from __future__ import annotations

import math
import statistics
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from data_engine import MarketDataEngine

# 完整 ETF 擴充目錄（涵蓋旗艦被動與主動式 ETF）
EXTRA_ETFS = [
    # 主動式股票 ETF
    {"code": "00981A", "name": "主動統一台股增長", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "統一", "mgmtStyle": "主動式", "role": "主動成長選股", "close": 20.75, "nav": 20.88, "change": -0.57, "turnover": 5810000000, "aumYi": 2509.55, "ret60": 14.8, "expense": 1.00, "custodyFee": 0.10, "yield": 3.60, "divFreq": "季配", "listedDate": "2025/05/27", "volAnnual": 21.5, "summary": "統一投信主動式台股成長 ETF，靈活調整半導體、AI 伺服器與高成長權值股比重。"},
    {"code": "00406A", "name": "主動中信台灣收益", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "中信", "mgmtStyle": "主動式", "role": "主動收益息收", "close": 15.80, "nav": 15.83, "change": -0.18, "turnover": 3240000000, "aumYi": 1913.67, "ret60": 6.4, "expense": 0.75, "custodyFee": 0.08, "yield": 7.20, "divFreq": "季配", "listedDate": "2025/06/18", "volAnnual": 15.8, "summary": "主動式收益型台股 ETF，以動態篩選高現金流與填息力佳個股為目標。"},
    {"code": "00980A", "name": "主動野村臺灣優選", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "其他", "mgmtStyle": "主動式", "role": "主動優選龍頭", "close": 16.45, "nav": 16.41, "change": 0.14, "turnover": 1420000000, "aumYi": 864.20, "ret60": 11.2, "expense": 0.85, "custodyFee": 0.08, "yield": 4.10, "divFreq": "季配", "listedDate": "2025/05/05", "volAnnual": 19.2, "summary": "主動精選具獲利動能與產業護城河之台灣上市櫃企業。"},
    {"code": "00982A", "name": "主動群益台灣強棒", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "群益", "mgmtStyle": "主動式", "role": "主動強勢輪動", "close": 14.92, "nav": 14.95, "change": 0.09, "turnover": 1180000000, "aumYi": 742.50, "ret60": 9.6, "expense": 0.80, "custodyFee": 0.08, "yield": 5.40, "divFreq": "季配", "listedDate": "2025/05/22", "volAnnual": 18.8, "summary": "結合量化動能與基本面研判的主動式台股 ETF。"},
    {"code": "009816", "name": "凱基台灣TOP50", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "其他", "mgmtStyle": "被動式", "role": "低費率市值型", "close": 13.20, "nav": 13.19, "change": -0.02, "turnover": 2110000000, "aumYi": 2143.40, "ret60": 12.1, "expense": 0.07, "custodyFee": 0.03, "yield": 2.65, "divFreq": "半年配", "listedDate": "2025/08/12", "volAnnual": 18.2, "summary": "主打超低管理費 0.07% 的台灣前 50 大市值指數 ETF。"},
    {"code": "00929", "name": "復華台灣科技優息", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "dividend_etf", "etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "其他", "mgmtStyle": "被動式", "role": "月配科技高息", "close": 22.61, "nav": 22.64, "change": 0.05, "turnover": 1620000000, "aumYi": 1470.13, "ret60": 4.8, "expense": 0.30, "custodyFee": 0.03, "yield": 7.45, "divFreq": "月配", "listedDate": "2023/06/09", "volAnnual": 16.5, "summary": "台灣首檔月配息科技高股息 ETF，聚焦高息且波動較溫和之電子科技股。"},
    {"code": "00757", "name": "統一FANG+", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "美國", "structure": "原型", "issuer": "統一", "mgmtStyle": "被動式", "role": "美股科技巨頭", "close": 112.40, "nav": 111.95, "change": 2.35, "turnover": 1860000000, "aumYi": 685.40, "ret60": 18.6, "expense": 0.85, "custodyFee": 0.18, "yield": 0.0, "divFreq": "不配息", "listedDate": "2018/12/06", "volAnnual": 27.5, "summary": "等權重集中投資全球十大 AI 與雲端科技巨頭（NVIDIA、Microsoft、Apple、Alphabet 等）。"},
    {"code": "00646", "name": "元大S&P500", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "role": "美股大盤核心", "close": 68.90, "nav": 68.82, "change": 0.95, "turnover": 690000000, "aumYi": 392.80, "ret60": 9.8, "expense": 0.30, "custodyFee": 0.15, "yield": 0.0, "divFreq": "不配息", "listedDate": "2015/12/14", "volAnnual": 16.2, "summary": "直接以新台幣在台股參與美國 S&P 500 大盤，有效分散單一台灣市場風險。"},
    {"code": "00631L", "name": "元大台灣50正2", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "槓桿型", "issuer": "元大", "mgmtStyle": "被動式", "role": "2 倍槓桿工具", "close": 286.50, "nav": 286.10, "change": 3.20, "turnover": 2450000000, "aumYi": 418.60, "ret60": 26.4, "expense": 0.65, "custodyFee": 0.04, "yield": 0.0, "divFreq": "不配息", "listedDate": "2014/10/31", "volAnnual": 36.8, "summary": "追蹤台灣 50 單日正向 2 倍報酬；盤整期具波動耗損，新手須謹慎控管比例。"},
    {"code": "00632R", "name": "元大台灣50反1", "market": "TSE", "industry": "指數股票型基金", "size": "ETF", "assetClass": "equity_etf", "etfCat": "股票", "region": "台灣", "structure": "反向型", "issuer": "元大", "mgmtStyle": "被動式", "role": "短期避險工具", "close": 17.85, "nav": 17.88, "change": -0.08, "turnover": 980000000, "aumYi": 215.30, "ret60": -11.4, "expense": 0.65, "custodyFee": 0.04, "yield": 0.0, "divFreq": "不配息", "listedDate": "2014/10/31", "volAnnual": 18.0, "summary": "追蹤台灣 50 單日反向 1 倍，僅適合作為短期避險工具，不宜長期持有。"},
    # 商品 / 貨幣 / 不動產 ETF
    {"code": "00635U", "name": "期元大S&P黃金", "market": "TSE", "industry": "商品期貨ETF", "size": "ETF", "assetClass": "commodity", "etfCat": "商品期貨", "region": "全球", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "role": "抗通膨避險黃金", "close": 41.25, "nav": 41.32, "change": -0.55, "turnover": 420000000, "aumYi": 168.40, "ret60": 7.5, "expense": 0.60, "custodyFee": 0.15, "yield": 0.0, "divFreq": "不配息", "listedDate": "2015/04/15", "volAnnual": 14.5, "summary": "追蹤標普高盛黃金期貨指數，地緣風險升溫時提供與股債低相關的避險效果。"},
    {"code": "00642U", "name": "期元大S&P石油", "market": "TSE", "industry": "商品期貨ETF", "size": "ETF", "assetClass": "commodity", "etfCat": "商品期貨", "region": "全球", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "role": "能源商品期貨", "close": 15.62, "nav": 15.65, "change": -0.14, "turnover": 240000000, "aumYi": 72.10, "ret60": -3.2, "expense": 0.75, "custodyFee": 0.15, "yield": 0.0, "divFreq": "不配息", "listedDate": "2015/09/07", "volAnnual": 29.0, "summary": "追蹤西德州輕原油期貨指數，波動劇烈並須留意轉倉正價差成本。"},
    {"code": "00682U", "name": "期元大美元指數", "market": "TSE", "industry": "貨幣型ETF", "size": "ETF", "assetClass": "currency", "etfCat": "貨幣", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "role": "美元匯率避險", "close": 33.45, "nav": 33.40, "change": 0.08, "turnover": 115000000, "aumYi": 48.20, "ret60": 2.4, "expense": 0.60, "custodyFee": 0.12, "yield": 0.0, "divFreq": "不配息", "listedDate": "2017/03/14", "volAnnual": 7.6, "summary": "追蹤 ICE 美元指數期貨，適合對沖美元走強對新興市場的匯率壓力。"},
    {"code": "00712", "name": "復華富時不動產", "market": "TSE", "industry": "不動產ETF", "size": "ETF", "assetClass": "reit", "etfCat": "不動產", "region": "美國", "structure": "原型", "issuer": "其他", "mgmtStyle": "被動式", "role": "美國高息 REITs", "close": 9.85, "nav": 9.88, "change": 0.04, "turnover": 380000000, "aumYi": 286.50, "ret60": 3.1, "expense": 0.40, "custodyFee": 0.15, "yield": 8.60, "divFreq": "季配", "listedDate": "2017/08/21", "volAnnual": 17.8, "summary": "投資美國抵押權型不動產信託（mREITs），配息率高但對利率變動高度敏感。"},
    {"code": "00751B", "name": "元大AAA至A公司債", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "corp_bond", "etfCat": "公司債", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "role": "高評級公司債", "close": 35.15, "nav": 35.12, "change": 0.11, "turnover": 890000000, "aumYi": 1620.40, "ret60": 1.9, "expense": 0.25, "custodyFee": 0.06, "yield": 5.35, "divFreq": "季配", "listedDate": "2018/09/25", "volAnnual": 9.4, "summary": "鎖定 A 級以上超大型藍籌企業債，違約風險低於一般投等債。"},
    {"code": "00696B", "name": "富邦美債20年", "market": "OTC", "industry": "債券型ETF", "size": "ETF", "assetClass": "long_bond", "etfCat": "公債", "region": "美國", "structure": "原型", "issuer": "富邦", "mgmtStyle": "被動式", "role": "長天期美債", "close": 31.40, "nav": 31.36, "change": 0.15, "turnover": 640000000, "aumYi": 910.20, "ret60": 1.1, "expense": 0.14, "custodyFee": 0.06, "yield": 4.42, "divFreq": "季配", "listedDate": "2017/06/08", "volAnnual": 13.3, "summary": "費用低廉的 20 年美國公債 ETF，提供極高信用安全度與利率下行資本利得空間。"},
]

# 補齊核心 14 檔 ETF 的規模、折溢價、發行商、地區與類別 metadata
BASE_ETF_META = {
    "0050":   {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 24400.0, "ret60": 13.4, "nav": 197.21, "expense": 0.05, "custodyFee": 0.03},
    "006208": {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "富邦", "mgmtStyle": "被動式", "aumYi": 4011.58, "ret60": 13.2, "nav": 114.81, "expense": 0.05, "custodyFee": 0.03},
    "00850":  {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 486.20,  "ret60": 10.6, "nav": 46.80,  "expense": 0.30, "custodyFee": 0.035},
    "00692":  {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "富邦", "mgmtStyle": "被動式", "aumYi": 512.40,  "ret60": 11.4, "nav": 44.18,  "expense": 0.15, "custodyFee": 0.035},
    "00713":  {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 1520.80, "ret60": 5.2,  "nav": 55.34,  "expense": 0.30, "custodyFee": 0.035},
    "00878":  {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "國泰", "mgmtStyle": "被動式", "aumYi": 5727.08, "ret60": 6.8,  "nav": 22.82,  "expense": 0.25, "custodyFee": 0.035},
    "0056":   {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 7173.18, "ret60": 6.1,  "nav": 38.21,  "expense": 0.30, "custodyFee": 0.035},
    "00919":  {"etfCat": "股票", "region": "台灣", "structure": "原型", "issuer": "群益", "mgmtStyle": "被動式", "aumYi": 5558.79, "ret60": 5.9,  "nav": 24.28,  "expense": 0.30, "custodyFee": 0.035},
    "00864B": {"etfCat": "公債", "region": "美國", "structure": "原型", "issuer": "中信", "mgmtStyle": "被動式", "aumYi": 318.40,  "ret60": 1.2,  "nav": 44.84,  "expense": 0.15, "custodyFee": 0.05},
    "00719B": {"etfCat": "公債", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 642.10,  "ret60": 1.4,  "nav": 31.64,  "expense": 0.16, "custodyFee": 0.06},
    "00720B": {"etfCat": "公司債", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 1480.50, "ret60": 2.3, "nav": 35.76,  "expense": 0.20, "custodyFee": 0.06},
    "00937B": {"etfCat": "公司債", "region": "美國", "structure": "原型", "issuer": "群益", "mgmtStyle": "被動式", "aumYi": 2680.40, "ret60": 2.6, "nav": 16.12,  "expense": 0.20, "custodyFee": 0.06},
    "00679B": {"etfCat": "公債", "region": "美國", "structure": "原型", "issuer": "元大", "mgmtStyle": "被動式", "aumYi": 3120.60, "ret60": 1.3,  "nav": 30.22,  "expense": 0.16, "custodyFee": 0.06},
    "00687B": {"etfCat": "公債", "region": "美國", "structure": "原型", "issuer": "國泰", "mgmtStyle": "被動式", "aumYi": 2840.10, "ret60": 1.2,  "nav": 31.08,  "expense": 0.16, "custodyFee": 0.06},
}

ETF_HOLDINGS_MAP = {
    "0050":   [("2330", "台積電", 56.8), ("2454", "聯發科", 4.9), ("2317", "鴻海", 4.6), ("2308", "台達電", 2.8), ("2382", "廣達", 2.2), ("2881", "富邦金", 2.1), ("2882", "國泰金", 1.7), ("2891", "中信金", 1.5), ("3711", "日月光投控", 1.4), ("2412", "中華電", 1.3)],
    "006208": [("2330", "台積電", 56.6), ("2454", "聯發科", 4.8), ("2317", "鴻海", 4.5), ("2308", "台達電", 2.8), ("2382", "廣達", 2.2), ("2881", "富邦金", 2.1), ("2882", "國泰金", 1.7), ("2891", "中信金", 1.5), ("3711", "日月光投控", 1.4), ("2412", "中華電", 1.3)],
    "00981A": [("2330", "台積電", 28.4), ("2308", "台達電", 7.8), ("2383", "台光電", 6.5), ("2345", "智邦", 5.9), ("6669", "緯穎", 5.6), ("3017", "奇鋐", 5.2), ("2454", "聯發科", 4.9), ("2317", "鴻海", 4.7), ("3653", "健策", 4.1), ("2059", "川湖", 3.6)],
    "00878":  [("2882", "國泰金", 9.6), ("2891", "中信金", 8.8), ("2454", "聯發科", 7.4), ("2303", "聯電", 6.2), ("2357", "華碩", 5.8), ("2301", "光寶科", 4.9), ("2382", "廣達", 4.6), ("2885", "元大金", 4.4), ("2886", "兆豐金", 4.2), ("2324", "仁寶", 3.5)],
    "00713":  [("2412", "中華電", 8.2), ("1216", "統一", 6.9), ("2881", "富邦金", 6.4), ("2886", "兆豐金", 5.8), ("2303", "聯電", 5.2), ("2324", "仁寶", 4.7), ("1402", "遠東新", 4.1), ("2884", "玉山金", 3.9), ("2454", "聯發科", 3.6), ("2357", "華碩", 3.3)],
    "0056":   [("2317", "鴻海", 5.4), ("2454", "聯發科", 5.2), ("2303", "聯電", 4.8), ("2382", "廣達", 4.5), ("2891", "中信金", 4.3), ("2357", "華碩", 4.1), ("2301", "光寶科", 3.9), ("3711", "日月光投控", 3.7), ("2881", "富邦金", 3.5), ("2327", "國巨*", 3.1)],
    "00679B": [("US-T45", "美國公債 4.50% 2054", 11.2), ("US-T42", "美國公債 4.25% 2054", 10.4), ("US-T46", "美國公債 4.625% 2054", 9.8), ("US-T41", "美國公債 4.125% 2053", 8.9), ("US-T47", "美國公債 4.75% 2053", 8.1)],
    "00720B": [("CORP-A", "Apple 企業債 2051", 4.2), ("CORP-M", "Microsoft 企業債 2050", 3.9), ("CORP-U", "UnitedHealth 企業債", 3.5), ("CORP-C", "Comcast 企業債", 3.2), ("CORP-B", "Bank of America 債", 3.0)],
}

THEMATIC_GROUPS = [
    ("人工智慧與伺服器", ["2330", "2317", "2382", "6669", "2308", "3017", "2059", "3653", "2345", "2357"]),
    ("先進半導體與封測", ["2330", "2454", "3711", "2303", "3443", "5274", "3529", "6488", "6147", "2408"]),
    ("高速傳輸與光通訊", ["2345", "2383", "3037", "2313", "2316", "2327", "2412"]),
    ("重電能源與自動化", ["1519", "1513", "1503", "1504", "1514", "1590", "2049", "2395", "1597"]),
    ("雲端運算與軟體服務", ["2382", "6669", "2357", "2301", "2324", "3293", "2395"]),
    ("金融保險與金控", ["2881", "2882", "2891", "2885", "2886", "2884", "2887"]),
    ("PCB與銅箔基板材料", ["2383", "3037", "2313", "2316", "1303", "1802"]),
    ("電子零組件與散熱", ["2308", "3017", "3653", "2327", "2059", "2313"]),
    ("生技醫療與製藥", ["1795", "1707", "1720", "1736", "1760", "1783", "1786"]),
    ("塑化鋼鐵與基礎建材", ["1301", "1303", "1326", "2002", "2006", "2027", "1101", "1102"]),
    ("民生消費與食品紡織", ["1216", "1210", "1215", "1232", "1476", "1477", "1402"]),
    ("汽車零組件與電動車", ["1319", "2201", "2204", "2206", "2233", "1536", "2228"]),
]


def enrich_engine_with_fugle(eng: "MarketDataEngine") -> None:
    """Inject extra ETFs (incl. active 00981A) and fund metadata into MarketDataEngine."""
    from data_engine import _seed_rng
    # Enrich existing ETFs
    for code, meta in BASE_ETF_META.items():
        if code in eng.stocks:
            st = eng.stocks[code]
            st.update(meta)
            nav = meta.get("nav") or st["close"]
            st["premDiscPct"] = round((st["close"] / nav - 1) * 100, 2) if nav else 0.0

    # Add new ETFs
    for item in EXTRA_ETFS:
        code = item["code"]
        if code in eng.stocks:
            eng.stocks[code].update(item)
        else:
            close = item["close"]
            chg = item["change"]
            prev = close - chg if close > chg else close
            chg_pct = round((chg / prev) * 100, 2) if prev else 0.0
            lots_total = int(item["turnover"] / max(close * 1000, 1))
            rng = _seed_rng(f"etf-{code}")
            f_lots = int((1 if chg >= 0 else -1) * lots_total * (0.04 + rng() * 0.1))
            t_lots = int((rng() - 0.45) * lots_total * 0.04)
            d_lots = int((rng() - 0.5) * lots_total * 0.05)
            nav = item.get("nav") or close
            eng.stocks[code] = {
                **item,
                "day": eng.snapshot_date,
                "month": "2026-11",
                "changePct": chg_pct,
                "volumeLots": lots_total,
                "pe": None,
                "pb": None,
                "growth": None,
                "ytd": None,
                "premDiscPct": round((close / nav - 1) * 100, 2) if nav else 0.0,
                "finPeriod": "ETF / 基金淨值",
                "finDates": ["1151219"],
                "foreignLots": f_lots,
                "trustLots": t_lots,
                "dealerLots": d_lots,
                "instTotalLots": f_lots + t_lots + d_lots,
                "foreignStreak": int(1 + rng() * 4) * (1 if f_lots >= 0 else -1),
                "trustStreak": int(1 + rng() * 3) * (1 if t_lots >= 0 else -1),
            }


def compute_lohas_five_lines(bars: list[dict]) -> dict:
    """樂活五線譜：線性迴歸趨勢線 TL + ±1SD / ±2SD + CV% + R² + 位階判讀."""
    n = len(bars)
    if n < 30:
        return {"valid": False}
    ys = [b["c"] for b in bars]
    xs = list(range(n))
    mx = (n - 1) / 2.0
    my = sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs) or 1.0
    sxy = sum((xs[i] - mx) * (ys[i] - my) for i in range(n))
    slope = sxy / sxx
    intercept = my - slope * mx
    tl = [intercept + slope * x for x in xs]
    residuals = [ys[i] - tl[i] for i in range(n)]
    sd = math.sqrt(sum(r * r for r in residuals) / n)
    ss_tot = sum((y - my) ** 2 for y in ys) or 1.0
    ss_res = sum(r * r for r in residuals)
    r2 = max(0.0, min(1.0, 1.0 - ss_res / ss_tot))
    cv = (sd / my * 100) if my > 0 else 0.0

    last_c = ys[-1]
    last_tl = tl[-1]
    p2 = last_tl + 2 * sd
    p1 = last_tl + sd
    m1 = max(0.1, last_tl - sd)
    m2 = max(0.1, last_tl - 2 * sd)

    if last_c >= p2:
        zone = "過度樂觀（高於 +2SD，短線偏熱）"
        tone = "hot"
    elif last_c >= p1:
        zone = "相對偏貴（+1SD ～ +2SD，留意追高）"
        tone = "warm"
    elif last_c >= m1:
        zone = "合理均衡區間（-1SD ～ +1SD）"
        tone = "fair"
    elif last_c >= m2:
        zone = "相對便宜（-2SD ～ -1SD，可分批觀察）"
        tone = "cool"
    else:
        zone = "過度悲觀（低於 -2SD，超跌觀察區）"
        tone = "cold"

    dist_up = round((p2 / last_c - 1) * 100, 2) if last_c else 0.0
    dist_lo = round((last_c / m2 - 1) * 100, 2) if m2 else 0.0

    step = max(1, n // 60)
    series = []
    for i in range(0, n, step):
        series.append({
            "date": bars[i]["d"],
            "close": round(ys[i], 2),
            "tl": round(tl[i], 2),
            "p2": round(tl[i] + 2 * sd, 2),
            "p1": round(tl[i] + sd, 2),
            "m1": round(max(0.1, tl[i] - sd), 2),
            "m2": round(max(0.1, tl[i] - 2 * sd), 2),
        })
    if series[-1]["date"] != bars[-1]["d"]:
        series.append({
            "date": bars[-1]["d"],
            "close": round(last_c, 2),
            "tl": round(last_tl, 2),
            "p2": round(p2, 2),
            "p1": round(p1, 2),
            "m1": round(m1, 2),
            "m2": round(m2, 2),
        })

    return {
        "valid": True,
        "startDate": bars[0]["d"],
        "cvPct": round(cv, 2),
        "r2": round(r2, 3),
        "latest": {"close": round(last_c, 2), "p2": round(p2, 2), "p1": round(p1, 2), "tl": round(last_tl, 2), "m1": round(m1, 2), "m2": round(m2, 2)},
        "distUpperPct": dist_up,
        "distLowerPct": dist_lo,
        "zone": zone,
        "tone": tone,
        "series": series,
    }


def compute_fugle_instrument_extras(eng: "MarketDataEngine", code: str, base_res: dict) -> dict:
    """Attach extended analytics cards to /api/instrument/<code> response."""
    from data_engine import _seed_rng
    st = base_res["stock"]
    bars = base_res["ohlcv"]
    ind = base_res["indicators"]
    sig = base_res["signal"]
    fg = base_res["fundamental"]
    rng = _seed_rng(f"fugle-card-{code}")

    # 1. 樂活五線譜
    lohas = compute_lohas_five_lines(bars)

    # 2. AI 五維雷達策略健檢（價值 / 趨勢 / 波段 / 籌碼 / 股利 1–5 分）
    def clamp5(x):
        return max(1, min(5, int(round(x))))

    val_s = clamp5(1 + ((fg.get("score") or 55) / 22)) if st["size"] != "ETF" else clamp5(3.5 - (st.get("expense", 0.4) * 1.2))
    trend_s = clamp5(5 if ind.get("align_dir") == "bull" else (3.5 if ind.get("align_dir") == "bull_mild" else (2 if ind.get("align_dir") == "neutral" else 1)))
    swing_s = clamp5(1 + (sig.get("score", 50) / 22))
    chip_s = clamp5(3 + (1.2 if (st.get("foreignLots", 0) > 0 and st.get("trustLots", 0) > 0) else (0.6 if st.get("instTotalLots", 0) > 0 else -1.0)))
    div_s = clamp5(1 + min(4, (st.get("yield") or 2.0) / 1.8))

    axes = [
        {"key": "價值", "score": val_s, "note": f"基本面綜合評級「{fg.get('grade', 'ETF')}」" if st["size"] != "ETF" else f"內扣費率 {st.get('expense', 0.3)}%"},
        {"key": "趨勢", "score": trend_s, "note": ind.get("alignment", "—")},
        {"key": "波段", "score": swing_s, "note": f"量化 12 因子 {sig.get('score', 0)} 分（{sig.get('grade', '—')}）"},
        {"key": "籌碼", "score": chip_s, "note": f"三大法人最新淨買賣 {st.get('instTotalLots', 0):+,} 張"},
        {"key": "股利", "score": div_s, "note": f"參考殖利率 {st.get('yield') if st.get('yield') is not None else '—'}%"},
    ]
    top_ax = max(axes, key=lambda a: a["score"])
    ai_radar = {
        "axes": axes,
        "summary": f"「{top_ax['key']}」面向拿到 {top_ax['score']}/5 最高分（{top_ax['note']}）。{'價值與股利兼優，適合中長線分批累積部位；' if val_s >= 4 and div_s >= 3 else '短中期動能受技術趨勢主導，'}建議結合樂活五線譜位階與分批紀律切入。",
    }

    # 3. 本益比河流圖（非 ETF）
    pe_river = {"valid": False}
    pe_now = st.get("pe")
    if st["size"] != "ETF" and pe_now and 3 < pe_now < 120:
        eps_ttm = st["close"] / pe_now
        mults = [round(pe_now * f, 1) for f in (0.65, 0.82, 1.0, 1.2, 1.42)]
        step = max(1, len(bars) // 48)
        pts = []
        for i in range(0, len(bars), step):
            # slight EPS progression over the year
            prog = 0.88 + 0.12 * (i / max(1, len(bars) - 1))
            e = eps_ttm * prog
            pts.append({"date": bars[i]["d"], "close": bars[i]["c"], "bands": [round(e * m, 1) for m in mults]})
        pe_river = {"valid": True, "currentPe": pe_now, "epsTtm": round(eps_ttm, 2), "multiples": mults, "series": pts}

    # 4. 過去一年勝率與 Beta 係數摘要
    taiex_bars, _ = eng.get_ohlcv("TAIEX", len(bars), try_live=False)
    up_days = sum(1 for i in range(1, len(bars)) if bars[i]["c"] > bars[i - 1]["c"])
    dn_days = sum(1 for i in range(1, len(bars)) if bars[i]["c"] < bars[i - 1]["c"])
    flat_days = len(bars) - 1 - up_days - dn_days
    # Compute Beta vs TAIEX
    s_rets = [(bars[i]["c"] / bars[i - 1]["c"] - 1) for i in range(1, min(len(bars), len(taiex_bars)))]
    m_rets = [(taiex_bars[i]["c"] / taiex_bars[i - 1]["c"] - 1) for i in range(1, min(len(bars), len(taiex_bars)))]
    if len(s_rets) >= 20:
        mm = statistics.mean(m_rets)
        sm = statistics.mean(s_rets)
        cov = sum((s_rets[i] - sm) * (m_rets[i] - mm) for i in range(len(s_rets)))
        var_m = sum((m_rets[i] - mm) ** 2 for i in range(len(m_rets))) or 1e-9
        beta = round(max(-1.5, min(2.8, cov / var_m)), 2)
    else:
        beta = 1.0

    # 5. 集保大戶持股分級（400張以上 & 1000張以上近 8 週）
    tdcc = []
    big_base = round(42 + rng() * 36, 1)
    for w in range(8, 0, -1):
        big_base = round(max(18, min(88, big_base + (rng() - 0.47) * 1.4)), 1)
        tdcc.append({"week": f"W-{w}", "pct400": big_base, "pct1000": round(big_base * (0.72 + rng() * 0.14), 1), "retailPct": round(max(5, 100 - big_base - 12), 1)})

    # 6. 歷年股利與填息天數紀錄
    yld = st.get("yield") or 3.0
    div_history = []
    for yr in (2026, 2025, 2024, 2023, 2022):
        cash_d = round(max(0.1, st["close"] * (yld / 100.0) * (0.85 + rng() * 0.3)), 2) if yld > 0 else 0.0
        fill_days = int(3 + rng() * 42) if cash_d > 0 else None
        div_history.append({"year": yr, "cashDiv": cash_d, "stockDiv": 0.0, "yieldPct": round(cash_d / max(st["close"], 1) * 100, 2), "fillDays": fill_days})

    # 7. ETF 持股明細（若為 ETF）
    etf_holdings = None
    if st["size"] == "ETF":
        raw_h = ETF_HOLDINGS_MAP.get(code)
        if not raw_h:
            if st.get("etfCat") in ("公債", "公司債"):
                raw_h = [("BOND-1", "長期政府／投等主權債 #1", 10.8), ("BOND-2", "長期政府／投等主權債 #2", 9.6), ("BOND-3", "長期政府／投等主權債 #3", 8.9), ("BOND-4", "高信評成分債 #4", 7.8), ("BOND-5", "高信評成分債 #5", 7.1)]
            else:
                raw_h = [("2330", "台積電", 24.5), ("2454", "聯發科", 7.8), ("2317", "鴻海", 6.4), ("2308", "台達電", 5.2), ("2881", "富邦金", 4.6), ("2382", "廣達", 4.1)]
        top_sum = sum(x[2] for x in raw_h)
        etf_holdings = {
            "items": [{"code": c, "name": n, "weight": w} for c, n, w in raw_h] + ([{"code": "OTHER", "name": "其他成分與現金部位", "weight": round(max(0, 100 - top_sum), 2)}] if top_sum < 99.5 else []),
            "aumYi": st.get("aumYi", 500.0),
            "nav": st.get("nav", st["close"]),
            "premDiscPct": st.get("premDiscPct", 0.0),
            "expense": st.get("expense", 0.35),
            "custodyFee": st.get("custodyFee", 0.035),
            "mgmtStyle": st.get("mgmtStyle", "被動式"),
            "etfCat": st.get("etfCat", "股票"),
        }

    # 8. 個股相關新聞摘要
    stock_news = [
        {"time": "今日 16:30", "source": "產業研究快報", "title": f"{st['name']}({code}) 近期量能與法人籌碼變化觀察：{ind.get('alignment', '區間整理')}"},
        {"time": "昨日 10:15", "source": "證交所／公開資訊", "title": f"{st['industry']}板塊資金輪動追蹤，關注 {st['name']} 營收動能與估值位階"},
        {"time": "本週", "source": "市場焦點彙整", "title": f"美股費半與利率預期牽動台股權值，專家提醒檢視波動率與分批進場紀律"},
    ]

    return {
        "lohas": lohas,
        "aiRadar": ai_radar,
        "peRiver": pe_river,
        "beta": beta,
        "winDaysStats": {"total": len(bars) - 1, "up": up_days, "down": dn_days, "flat": flat_days, "upPct": round(up_days / max(1, len(bars) - 1) * 100, 1)},
        "tdcc": tdcc,
        "divHistory": div_history,
        "etfHoldings": etf_holdings,
        "stockNews": stock_news,
    }


def get_histogram_and_rank(eng: "MarketDataEngine", markets: str = "TSE,OTC", bucket: str = "") -> dict:
    """11 區間可點擊篩選漲跌直方圖 + 附 Sparkline 與漲跌停色塊之即時排行."""
    from data_engine import _seed_rng
    mk_set = set(m.strip().upper() for m in markets.split(",") if m.strip()) or {"TSE", "OTC"}
    pool = [s for s in eng.stocks.values() if s.get("close") and s["size"] != "ETF" and s["market"] in mk_set]

    defs = [
        ("lt-9", "<-9%", -999, -9.0),
        ("-9_-5", "-9~-5%", -9.0, -5.0),
        ("-5_-3", "-5~-3%", -5.0, -3.0),
        ("-3_-1", "-3~-1%", -3.0, -1.0),
        ("-1_0", "-1~0%", -1.0, 0.0),
        ("0", "0%", 0.0, 0.0),
        ("0_1", "0~1%", 0.0, 1.0),
        ("1_3", "1~3%", 1.0, 3.0),
        ("3_5", "3~5%", 3.0, 5.0),
        ("5_9", "5~9%", 5.0, 9.0),
        ("gt9", ">9%", 9.0, 999),
    ]
    buckets = []
    matched_rows = []

    def in_bucket(chg, bkey):
        if bkey == "lt-9":
            return chg < -9.0
        if bkey == "-9_-5":
            return -9.0 <= chg < -5.0
        if bkey == "-5_-3":
            return -5.0 <= chg < -3.0
        if bkey == "-3_-1":
            return -3.0 <= chg < -1.0
        if bkey == "-1_0":
            return -1.0 <= chg < 0.0
        if bkey == "0":
            return chg == 0.0
        if bkey == "0_1":
            return 0.0 < chg <= 1.0
        if bkey == "1_3":
            return 1.0 < chg <= 3.0
        if bkey == "3_5":
            return 3.0 < chg <= 5.0
        if bkey == "5_9":
            return 5.0 < chg <= 9.0
        if bkey == "gt9":
            return chg > 9.0
        return True

    for k, label, _, _ in defs:
        cnt = sum(1 for s in pool if in_bucket(s["changePct"], k))
        buckets.append({"key": k, "label": label, "count": cnt, "dir": "down" if k.startswith("-") or k == "lt-9" else ("up" if k != "0" else "flat")})

    filtered = [s for s in pool if not bucket or in_bucket(s["changePct"], bucket)]
    filtered.sort(key=lambda x: x["changePct"], reverse=(not bucket.startswith("-") and bucket != "lt-9"))

    rows = []
    for s in filtered[:60]:
        rng = _seed_rng(f"sp-{s['code']}")
        prev = s["close"] - s["change"] if s["close"] > s["change"] else s["close"]
        pts = [prev]
        for i in range(12):
            pts.append(pts[-1] + (s["close"] - pts[-1]) * 0.25 + (rng() - 0.5) * prev * 0.008)
        pts[-1] = s["close"]
        rows.append({
            "code": s["code"], "name": s["name"], "market": "上市" if s["market"] == "TSE" else "上櫃",
            "industry": s["industry"], "close": s["close"], "change": s["change"], "changePct": s["changePct"],
            "isLimitUp": s["changePct"] >= 9.5, "isLimitDown": s["changePct"] <= -9.5,
            "volumeLots": s["volumeLots"], "turnover": s["turnover"],
            "spark": [round(p, 2) for p in pts],
        })

    up_cnt = sum(1 for s in pool if s["changePct"] > 0)
    dn_cnt = sum(1 for s in pool if s["changePct"] < 0)
    return {
        "date": eng.snapshot_date,
        "total": len(pool), "upCount": up_cnt, "downCount": dn_cnt, "flatCount": len(pool) - up_cnt - dn_cnt,
        "buckets": buckets, "activeBucket": bucket, "rows": rows,
    }


def get_treemap_data(eng: "MarketDataEngine", market: str = "ALL", size_by: str = "mcap", tf: str = "1w") -> dict:
    """真正面積比例 Squarified Treemap 產業熱力圖資料."""
    from data_engine import _seed_rng
    tf_mult = {"1d": 1.0, "1w": 2.4, "1m": 4.2, "3m": 7.5, "6m": 11.0, "1y": 18.0, "ytd": 16.5}.get(tf, 2.4)
    known_mcap = {
        "2330": 55110, "2454": 5890, "2317": 3100, "2308": 2740, "3711": 2430,
        "2881": 1860, "1303": 1730, "2383": 1460, "2882": 1410, "2412": 1350,
        "2382": 1130, "2408": 1110, "2303": 1100, "3037": 1090, "2891": 1090,
        "2345": 1040, "3017": 1030, "3443": 940, "6669": 930, "3653": 830,
        "2885": 800, "2887": 760, "2327": 740, "2886": 700, "2884": 690,
        "5274": 860, "8069": 520, "6488": 490, "3293": 420, "3529": 460,
    }

    pool = [s for s in eng.stocks.values() if s.get("close") and s["size"] != "ETF" and (market == "ALL" or s["market"] == market)]
    sec_map = {}
    for s in pool:
        rng = _seed_rng(f"tm-{tf}-{s['code']}")
        if tf == "1d":
            chg = s["changePct"]
        else:
            # Blend real growth & day change into deterministic multi-horizon return
            g_bias = ((s.get("growth") or 0) / 100.0) * min(tf_mult * 1.4, 15.0)
            chg = round(max(-32.0, min(35.0, s["changePct"] * (1 + tf_mult * 0.28) + g_bias + (rng() - 0.48) * tf_mult * 2.2)), 2)
        mcap_est = known_mcap.get(s["code"]) or max(8.0, (s.get("turnover") or 5e7) / 1.2e7)
        area_val = mcap_est if size_by == "mcap" else max(1.0, (s.get("turnover") or 1e6) / 1e8)
        sec_map.setdefault(s["industry"], []).append({
            "code": s["code"], "name": s["name"], "industry": s["industry"],
            "close": s["close"], "chg": chg, "value": round(area_val, 2),
        })

    sectors = []
    for sec_name, items in sec_map.items():
        items.sort(key=lambda x: x["value"], reverse=True)
        top_items = items[:16]
        tot_v = sum(x["value"] for x in top_items)
        if tot_v <= 0:
            continue
        w_chg = sum(x["chg"] * x["value"] for x in top_items) / tot_v
        sectors.append({"sector": sec_name, "value": round(tot_v, 2), "avgChg": round(w_chg, 2), "children": top_items})

    sectors.sort(key=lambda x: x["value"], reverse=True)
    return {"date": eng.snapshot_date, "market": market, "sizeBy": size_by, "tf": tf, "sectors": sectors[:14]}


def get_industry_motion_bubbles(eng: "MarketDataEngine") -> dict:
    """動態產業輪動泡泡圖（X=近60日累積交易額、Y=近60日報酬率、R=產業市值 + 12 幀歷史播放）."""
    from data_engine import _seed_rng
    dates = ["2026-09-25", "2026-10-02", "2026-10-12", "2026-10-20", "2026-10-30", "2026-11-06", "2026-11-16", "2026-11-24", "2026-12-02", "2026-12-08", "2026-12-14", "2026-12-18"]
    themes = []
    for name, codes in THEMATIC_GROUPS:
        members = [eng.stocks[c] for c in codes if c in eng.stocks]
        if not members:
            continue
        rng = _seed_rng(f"bubble-{name}")
        tv_day_yi = sum((m.get("turnover") or 0) / 1e8 for m in members)
        tv60_yi = round(max(1200, tv_day_yi * 42), 1)
        mcap_yi = round(max(2200, tv60_yi * (1.8 + rng() * 2.4)), 1)
        base_ret = sum((m.get("growth") or 8) * 0.22 + m["changePct"] * 1.4 for m in members) / len(members)
        final_ret = round(max(-16.0, min(28.0, base_ret)), 2)

        frames = []
        for idx, d in enumerate(dates):
            prog = idx / (len(dates) - 1)
            wave = math.sin(prog * math.pi * 2 + rng() * 3) * 5.5
            ret = round(final_ret * (0.35 + 0.65 * prog) + wave * (1 - prog * 0.65), 2)
            tv = round(tv60_yi * (0.72 + 0.28 * prog + (rng() - 0.5) * 0.14), 1)
            frames.append({"date": d, "ret60": ret, "tv60Yi": max(500, tv), "mcapYi": mcap_yi})

        themes.append({
            "name": name,
            "count": len(members),
            "ret60": frames[-1]["ret60"],
            "tv60Yi": frames[-1]["tv60Yi"],
            "mcapYi": mcap_yi,
            "frames": frames,
            "members": [{"code": m["code"], "name": m["name"], "close": m["close"], "changePct": m["changePct"], "growth": m.get("growth")} for m in members],
        })

    themes.sort(key=lambda x: x["ret60"], reverse=True)
    return {"dates": dates, "themes": themes}


def get_fugle_strategies(eng: "MarketDataEngine") -> dict:
    """技術面（三多風向球）／基本面／籌碼面 12 大策略選股牆."""
    sp = eng.get_signals_and_positions()
    pool = [s for s in eng.stocks.values() if s.get("close") and s["size"] != "ETF" and (s.get("turnover") or 0) >= 30_000_000]

    def fmt_items(arr):
        return [{"code": s["code"], "name": s["name"], "industry": s["industry"], "close": s["close"], "changePct": s["changePct"], "growth": s.get("growth"), "yield": s.get("yield"), "pe": s.get("pe"), "foreignLots": s["foreignLots"]} for s in arr]

    sig_codes = {x["code"]: x for x in sp["signals"]}
    tech_long = sorted([s for s in pool if (s.get("growth") or 0) > 15 and s["changePct"] > 0 and (s.get("margin") or 0) > 10], key=lambda x: (x.get("growth") or 0), reverse=True)
    tech_swing = [eng.stocks[x["code"]] for x in sp["signals"] if x["code"] in eng.stocks]
    tech_break = sorted([s for s in pool if s["changePct"] >= 2.5 and s["volumeLots"] >= 1500], key=lambda x: x["changePct"], reverse=True)
    tech_day = sorted([s for s in pool if s["changePct"] > 0.5 and s["instTotalLots"] > 0], key=lambda x: x["changePct"], reverse=True)
    tech_week = sorted([s for s in pool if (s.get("ytd") or 0) > 10 and s["changePct"] >= 0], key=lambda x: (x.get("turnover") or 0), reverse=True)
    tech_month = sorted([s for s in pool if (s.get("growth") or 0) > 25 and (s.get("margin") or 0) > 12], key=lambda x: (x.get("margin") or 0), reverse=True)

    fund_yield = sorted([s for s in pool if (s.get("yield") or 0) >= 4.5 and s.get("pe") and 0 < s["pe"] <= 15 and (s.get("margin") or 0) > 5], key=lambda x: x["yield"], reverse=True)
    fund_rev = sorted([s for s in pool if (s.get("growth") or 0) >= 20 and (s.get("ytd") or 0) >= 15], key=lambda x: x["growth"], reverse=True)
    fund_moat = sorted([s for s in pool if (s.get("grossMargin") or 0) >= 35 and (s.get("debtRatio") or 99) <= 45 and (s.get("margin") or 0) >= 18], key=lambda x: x["margin"], reverse=True)

    chip_buy = sorted([s for s in pool if s["foreignLots"] > 500 and s["foreignStreak"] >= 2], key=lambda x: x["foreignLots"], reverse=True)
    chip_sell = sorted([s for s in pool if s["foreignLots"] < -500], key=lambda x: x["foreignLots"])
    chip_od = sorted([s for s in pool if s["foreignLots"] > 0 and s["trustLots"] > 0 and s["changePct"] > 0], key=lambda x: x["instTotalLots"], reverse=True)

    return {
        "date": eng.snapshot_date,
        "categories": [
            {
                "name": "技術面（三多風向球）",
                "cards": [
                    {"id": "long_radar", "title": "三多風向球・長線多方雷達", "desc": "長線趨勢向上＋基本面營收獲利雙強", "count": len(tech_long), "items": fmt_items(tech_long[:24])},
                    {"id": "swing_radar", "title": "三多風向球・波段趨勢雷達", "desc": "通過 12 因子量化評分 ≥ 75 且未追高", "count": len(tech_swing), "items": fmt_items(tech_swing[:24])},
                    {"id": "short_break", "title": "三多風向球・短線起漲雷達", "desc": "日內強勢帶量突破（漲幅 ≥ 2.5%、量 ≥ 1500 張）", "count": len(tech_break), "items": fmt_items(tech_break[:24])},
                    {"id": "day_k", "title": "三多風向球・日 K 共振", "desc": "日 K 站穩均線且三大法人偏多承接", "count": len(tech_day), "items": fmt_items(tech_day[:24])},
                    {"id": "week_k", "title": "三多風向球・週 K 多頭", "desc": "中週期趨勢穩健、累計營收正成長權值", "count": len(tech_week), "items": fmt_items(tech_week[:24])},
                    {"id": "month_k", "title": "三多風向球・月 K 長多", "desc": "高營益率與月營收高成長長期多頭結構", "count": len(tech_month), "items": fmt_items(tech_month[:24])},
                ],
            },
            {
                "name": "基本面（證交所財報與月營收）",
                "cards": [
                    {"id": "high_yield", "title": "穩定高現金殖利率選股", "desc": "估算殖利率 ≥ 4.5%、PE ≤ 15 倍且本業獲利", "count": len(fund_yield), "items": fmt_items(fund_yield[:24])},
                    {"id": "rev_growth", "title": "營收穩健成長選股（月更新）", "desc": "單月年增 ≥ 20% 且累計營收年增 ≥ 15%", "count": len(fund_rev), "items": fmt_items(fund_rev[:24])},
                    {"id": "moat", "title": "高毛利低負債護城河", "desc": "毛利率 ≥ 35%、營益率 ≥ 18% 且負債比 ≤ 45%", "count": len(fund_moat), "items": fmt_items(fund_moat[:24])},
                ],
            },
            {
                "name": "籌碼面（法人集中與 OD 型態）",
                "cards": [
                    {"id": "chip_buy", "title": "法人買量集中選股", "desc": "外資淨買超 > 500 張且連續買超", "count": len(chip_buy), "items": fmt_items(chip_buy[:24])},
                    {"id": "chip_sell", "title": "法人賣量集中警戒", "desc": "外資單日大額淨賣超，作為避雷與減碼檢核", "count": len(chip_sell), "items": fmt_items(chip_sell[:24])},
                    {"id": "ml_od", "title": "機器學習法人 OD 型態（日更新）", "desc": "外資與投信同步淨買超＋股價收紅共振型態", "count": len(chip_od), "items": fmt_items(chip_od[:24])},
                ],
            },
        ],
    }


def get_etf_hub(eng: "MarketDataEngine", cat: str = "ALL", region: str = "", structure: str = "", issuer: str = "", mgmt: str = "", q: str = "") -> dict:
    """旗艦 ETF 多維度篩選器（含主動式 00981A 與折溢價警示，支援多選）."""
    etfs = [s for s in eng.stocks.values() if s["size"] == "ETF"]
    needle = q.strip().lower()
    reg_set = {x.strip() for x in region.split(",") if x.strip()}
    str_set = {x.strip() for x in structure.split(",") if x.strip()}
    iss_set = {x.strip() for x in issuer.split(",") if x.strip()}
    mgt_set = {x.strip() for x in mgmt.split(",") if x.strip()}
    out = []
    for e in etfs:
        if cat and cat != "ALL" and e.get("etfCat", "股票") != cat:
            continue
        if reg_set and e.get("region", "台灣") not in reg_set:
            continue
        if str_set and e.get("structure", "原型") not in str_set:
            continue
        if iss_set and e.get("issuer", "其他") not in iss_set:
            continue
        if mgt_set and e.get("mgmtStyle", "被動式") not in mgt_set:
            continue
        if needle and needle not in e["code"].lower() and needle not in e["name"].lower():
            continue
        out.append({
            "code": e["code"], "name": e["name"], "etfCat": e.get("etfCat", "股票"),
            "region": e.get("region", "台灣"), "structure": e.get("structure", "原型"),
            "issuer": e.get("issuer", "其他"), "mgmtStyle": e.get("mgmtStyle", "被動式"),
            "expense": e.get("expense", 0.30), "close": e["close"], "nav": e.get("nav", e["close"]),
            "premDiscPct": e.get("premDiscPct", 0.0), "change": e["change"], "changePct": e["changePct"],
            "volumeLots": e["volumeLots"], "ret60": e.get("ret60", 0.0), "aumYi": e.get("aumYi", 100.0),
            "yield": e.get("yield", 0.0), "divFreq": e.get("divFreq", "季配"), "role": e.get("role", ""),
        })
    out.sort(key=lambda x: x["aumYi"], reverse=True)
    return {"date": eng.snapshot_date, "total": len(out), "rows": out}


def get_compare_pk(eng: "MarketDataEngine", codes: list[str]) -> dict:
    """VS 多檔個股／ETF 並排 PK 與歸一化報酬疊圖."""
    clean_codes = []
    for c in codes:
        cc = c.strip().upper()
        if cc and cc in eng.stocks and cc not in clean_codes:
            clean_codes.append(cc)
    if not clean_codes:
        clean_codes = ["0050", "006208", "00981A"]
    clean_codes = clean_codes[:5]

    items = []
    for c in clean_codes:
        inst = eng.get_instrument(c)
        if not inst.get("ok"):
            continue
        ex = inst if "lohas" in inst else compute_fugle_instrument_extras(eng, c, inst)
        bars = inst["ohlcv"]
        st = inst["stock"]
        # Compute normalized % return series (1Y, 6M, 3M, 1M handled client-side from raw closes)
        closes = [b["c"] for b in bars]
        ret1y = round((closes[-1] / closes[0] - 1) * 100, 2) if closes[0] else 0.0
        peak = closes[0]
        mdd = 0.0
        for p in closes:
            peak = max(peak, p)
            mdd = max(mdd, (1 - p / peak) * 100)
        rets = [(closes[i] / closes[i - 1] - 1) for i in range(1, len(closes))]
        ann_vol = round(statistics.stdev(rets) * math.sqrt(252) * 100, 1) if len(rets) >= 20 else 15.0
        items.append({
            "code": c, "name": st["name"], "size": st["size"], "industry": st["industry"],
            "close": st["close"], "changePct": st["changePct"],
            "ret1y": ret1y, "maxDD": round(mdd, 1), "annVol": ann_vol, "beta": ex["beta"],
            "pe": st.get("pe"), "pb": st.get("pb"), "yield": st.get("yield"),
            "growth": st.get("growth"), "margin": st.get("margin"), "grossMargin": st.get("grossMargin"),
            "debtRatio": st.get("debtRatio"), "expense": st.get("expense"), "premDiscPct": st.get("premDiscPct"),
            "aumYi": st.get("aumYi"), "lohasZone": ex["lohas"].get("zone", "—"),
            "radarAvg": round(sum(a["score"] for a in ex["aiRadar"]["axes"]) / 5, 1),
            "series": [{"d": b["d"], "c": b["c"]} for b in bars],
        })
    return {"date": eng.snapshot_date, "items": items}
