"""Wait Duck • browser-only dispatch. Input is parsed as data, never evaluated."""
import json, urllib.parse
from data_engine import MarketDataEngine, run_single_backtest  # noqa: E402
from fugle_features import (  # noqa: E402
    get_compare_pk,
    get_etf_hub,
    get_fugle_strategies,
    get_histogram_and_rank,
    get_industry_motion_bubbles,
    get_treemap_data,
)
from iwencai_features import (  # noqa: E402
    get_iwencai_hub_home,
    get_master_strategies,
    get_screener_discovery,
    parse_and_run_nl_screener,
    run_iwencai_chat,
)

ENGINE = MarketDataEngine()


class Router:
    def _send_json(self, obj, status=200):
        return obj
    def request(self, url, body):
        parsed = urllib.parse.urlsplit(url)
        qs = urllib.parse.parse_qs(parsed.query)
        path = parsed.path
        q1 = lambda k, default="": (qs.get(k) or [default])[0]
        if body is None:
            return self._handle_api_get(path, q1)
        if path == "/api/refresh":
            ENGINE._cache.clear()
            return {"ok": True, "results": ENGINE.get_freshness_and_audit()}
        if path == "/api/backtest/run":
            code = str(body.get("code", "")).strip().upper()
            if code not in ENGINE.stocks:
                return {"ok": False, "error": "快照中查無這個代號。"}
            if not 0 < float(body["initialCash"]) <= 1.e10 or not 0 < float(body["riskPct"]) <= 100 or not 0 <= float(body["minScore"]) <= 100:
                return {"ok": False, "error": "請檢查本金、風險與分數。"}
        try:
            if path == "/api/report/generate":
                kind = body.get("kind", "premarket")
                return self._send_json({"ok": True, **ENGINE.get_report(kind=kind,report_date=body.get("date"))})
            if path == "/api/iwencai/chat":
                return self._send_json(run_iwencai_chat(
                    ENGINE,
                    message=str(body.get("message", "")),
                    mode=str(body.get("mode", "fast")),
                    intent=str(body.get("intent", "")),
                ))
            if path == "/api/backtest/run":
                code = str(body.get("code", "2330")).strip().upper()
                cash = float(body.get("initialCash", 500000))
                risk_pct = float(body.get("riskPct", 2.0))
                min_score = int(body.get("minScore", 70))
                st = ENGINE.stocks.get(code)
                bars, src = ENGINE.get_ohlcv(code, 242, try_live=False)
                res = run_single_backtest(bars, code, initial_cash=cash, risk_pct=risk_pct, min_score=min_score, is_etf=bool(st and st["size"] == "ETF"))
                res["name"] = st["name"] if st else code
                res["priceSource"] = src
                return self._send_json(res)
            raise ValueError("未知操作")
        except (KeyError, TypeError, ValueError):
            return {"ok":False,"error":"請確認輸入條件。"}

    def _handle_api_get(self, path: str, q1):
        if path == "/api/health":
            return self._send_json({"ok": True, "version": "6.0.0", "stocksCount": len(ENGINE.stocks), "snapshotDate": ENGINE.snapshot_date})
        if path == "/api/iwencai/home":
            return self._send_json(get_iwencai_hub_home(ENGINE))
        if path == "/api/iwencai/discovery":
            return self._send_json(get_screener_discovery(ENGINE))
        if path == "/api/iwencai/screen":
            return self._send_json(parse_and_run_nl_screener(ENGINE, q1("q", "")))
        if path == "/api/iwencai/strategies":
            return self._send_json(get_master_strategies(ENGINE))
        if path == "/api/fugle/histogram":
            return self._send_json(get_histogram_and_rank(ENGINE, markets=q1("markets", "TSE,OTC"), bucket=q1("bucket", "")))
        if path == "/api/fugle/treemap":
            return self._send_json(get_treemap_data(ENGINE, market=q1("market", "ALL"), size_by=q1("size_by", "mcap"), tf=q1("tf", "1w")))
        if path == "/api/fugle/industries":
            return self._send_json(get_industry_motion_bubbles(ENGINE))
        if path == "/api/fugle/strategies":
            return self._send_json(get_fugle_strategies(ENGINE))
        if path == "/api/fugle/etfs":
            return self._send_json(get_etf_hub(
                ENGINE,
                cat=q1("cat", "ALL"),
                region=q1("region", ""),
                structure=q1("structure", ""),
                issuer=q1("issuer", ""),
                mgmt=q1("mgmt", ""),
                q=q1("q", ""),
            ))
        if path == "/api/fugle/compare":
            codes = [c.strip().upper() for c in q1("codes", "0050,006208,00981A").split(",") if c.strip()]
            return self._send_json(get_compare_pk(ENGINE, codes))
        if path == "/api/overview":
            return self._send_json(ENGINE.get_overview())
        if path == "/api/market":
            return self._send_json({
                "environment": ENGINE.get_environment(),
                "flows": ENGINE.get_market_flows(),
                "breadth": ENGINE.get_breadth(),
                "world": ENGINE.get_world_markets(),
            })
        if path == "/api/market/screener":
            min_c = q1("min_chg")
            max_c = q1("max_chg")
            return self._send_json(ENGINE.get_screener(
                market=q1("market", "ALL"),
                sector=q1("sector", ""),
                size=q1("size", ""),
                q=q1("q", ""),
                min_chg=float(min_c) if min_c != "" else None,
                max_chg=float(max_c) if max_c != "" else None,
            ))
        if path == "/api/rankings":
            return self._send_json(ENGINE.get_rankings(market=q1("market", "ALL"), sector=q1("sector", "")))
        if path == "/api/radar":
            return self._send_json(ENGINE.get_radar(
                kind=q1("kind", "all"),
                sector=q1("sector", ""),
                q=q1("q", ""),
                sort_by=q1("sort", "score"),
            ))
        if path.startswith("/api/instrument/"):
            code = urllib.parse.unquote(path.split("/api/instrument/", 1)[1]).strip("/")
            res = ENGINE.get_instrument(code)
            return self._send_json(res, status=200 if res.get("ok") else 404)
        if path == "/api/signals":
            return self._send_json(ENGINE.get_signals_and_positions())
        if path == "/api/learning":
            return self._send_json(ENGINE.get_learning_shadow())
        if path == "/api/backtest/portfolio":
            return self._send_json(ENGINE.get_portfolio_backtest())
        if path.startswith("/api/backtest/"):
            code = urllib.parse.unquote(path.split("/api/backtest/", 1)[1]).strip("/").upper()
            st = ENGINE.stocks.get(code)
            bars, src = ENGINE.get_ohlcv(code, 242, try_live=False)
            res = run_single_backtest(bars, code, is_etf=bool(st and st["size"] == "ETF"))
            res["name"] = st["name"] if st else code
            res["priceSource"] = src
            return self._send_json(res)
        if path == "/api/calendar":
            return self._send_json(ENGINE.get_calendar())
        if path == "/api/news":
            return self._send_json(ENGINE.get_news())
        if path == "/api/report":
            return self._send_json(ENGINE.get_report(kind=q1("kind", "premarket"), report_date=q1("date", "") or None))
        if path == "/api/freshness":
            return self._send_json(ENGINE.get_freshness_and_audit())
        if path == "/api/search":
            return self._send_json({"items": ENGINE.search(q1("q", ""), limit=int(q1("limit", "12") or 12))})
        if path == "/api/wizard/catalog":
            return self._send_json(ENGINE.get_wizard_catalog())
        if path == "/api/watchlist/quotes":
            codes = [c.strip().upper() for c in q1("codes", "").split(",") if c.strip()]
            items = []
            for c in codes:
                s = ENGINE.stocks.get(c)
                if not s:
                    continue
                bars, _ = ENGINE.get_ohlcv(c, 30, try_live=False)
                items.append({**s, "spark": [b["c"] for b in bars[-18:]]})
            return self._send_json({"items": items})
        if path == "/api/financials/raw":
            return self._send_json(ENGINE.fin_raw)
        return self._send_json({"ok": False, "error": f"未知端點：{path}"}, status=404)


router = Router()
def handle(request):
    url, body = json.loads(request)
    result = router.request(url, body)
    return json.dumps(result, allow_nan=False, ensure_ascii=False, separators=(",", ":"))
