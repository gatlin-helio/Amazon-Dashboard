// =============================================================================
// MOCK DATA — single source of truth
// All panels (listings, ads, margin, reconciliation) derive from window.MOCK.rows.
// Demo data only. No real seller account is connected.
// =============================================================================

(function () {
  // Tiny seeded PRNG (mulberry32) so the dashboard is deterministic across reloads.
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32(20260603);
  const jitter = (base, pct) => base * (1 + (rand() - 0.5) * 2 * pct);

  const MARKETS = [
    { code: "US", label: "美国", currency: "USD", fx: 1.0 },
    { code: "UK", label: "英国", currency: "GBP", fx: 1.27 },
    { code: "DE", label: "德国", currency: "EUR", fx: 1.08 },
    { code: "JP", label: "日本", currency: "JPY", fx: 0.0067 },
  ];

  // 8 fictional SKUs with deliberately fake-looking IDs.
  const SKUS = [
    { id: "DEMO-SKU-001", name: "可折叠瑜伽垫 Pro", category: "运动健身", cogs_usd: 9.40 },
    { id: "DEMO-SKU-002", name: "便携保温咖啡杯 480ml", category: "厨房用品", cogs_usd: 5.10 },
    { id: "DEMO-SKU-003", name: "无线触控台灯 暖光款", category: "家居照明", cogs_usd: 12.30 },
    { id: "DEMO-SKU-004", name: "硅胶冰格 6 联", category: "厨房用品", cogs_usd: 2.20 },
    { id: "DEMO-SKU-005", name: "宠物自动喂食器 4L", category: "宠物用品", cogs_usd: 18.70 },
    { id: "DEMO-SKU-006", name: "便携蓝牙音箱 IPX7", category: "数码配件", cogs_usd: 14.60 },
    { id: "DEMO-SKU-007", name: "记忆棉腰靠 办公款", category: "办公健康", cogs_usd: 7.80 },
    { id: "DEMO-SKU-008", name: "户外折叠水壶 1L", category: "户外", cogs_usd: 4.50 },
  ];

  // Per-(market, sku) baselines drive the daily numbers so each panel reconciles.
  const BASELINES = {};
  MARKETS.forEach((m) => {
    SKUS.forEach((s) => {
      const baseDailyUnits = Math.max(2, Math.round(jitter(18, 0.6)));
      const basePriceUsd = jitter(s.cogs_usd * jitter(3.2, 0.25), 0.05);
      const baseAcos = jitter(0.22, 0.4); // 22% baseline, varies
      BASELINES[`${m.code}|${s.id}`] = {
        units: baseDailyUnits,
        price_usd: basePriceUsd,
        acos: baseAcos,
        refund_rate: jitter(0.025, 0.6),
      };
    });
  });

  // Inject a few "drift" stories the AI sidebar will surface.
  // DEMO-SKU-007 in DE: ACoS climbing in the last 7 days.
  // DEMO-SKU-002 in US: refund rate spike last 5 days.
  // DEMO-SKU-005 in JP: units stalling, listing buy-box flag.
  const today = new Date("2026-06-03T00:00:00Z");
  const days = 30;
  const rows = [];

  for (let d = days - 1; d >= 0; d--) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - d);
    const iso = date.toISOString().slice(0, 10);
    const dayIdx = days - 1 - d; // 0 = oldest, 29 = today

    MARKETS.forEach((m) => {
      SKUS.forEach((s) => {
        const b = BASELINES[`${m.code}|${s.id}`];

        // Drift stories — modulate baselines on recent days.
        let acosMul = 1, refundMul = 1, unitsMul = 1;
        if (s.id === "DEMO-SKU-007" && m.code === "DE" && dayIdx >= days - 7) {
          acosMul = 1 + (dayIdx - (days - 7)) * 0.09; // ramps to ~1.55x by today
        }
        if (s.id === "DEMO-SKU-002" && m.code === "US" && dayIdx >= days - 5) {
          refundMul = 2.4;
        }
        if (s.id === "DEMO-SKU-005" && m.code === "JP" && dayIdx >= days - 6) {
          unitsMul = 0.45;
        }

        const units = Math.max(0, Math.round(jitter(b.units, 0.25) * unitsMul));
        const price_usd = jitter(b.price_usd, 0.03);
        const revenue_usd = +(units * price_usd).toFixed(2);
        const ad_spend_usd = +(revenue_usd * Math.min(0.95, b.acos * acosMul) * (units > 0 ? 1 : 0)).toFixed(2);
        const ad_clicks = Math.round(jitter(units * 14, 0.3));
        const ad_impressions = Math.round(ad_clicks * jitter(85, 0.2));
        const fba_fees_usd = +(revenue_usd * jitter(0.15, 0.1)).toFixed(2);
        const cogs_usd = +(units * s.cogs_usd).toFixed(2);
        const refund_units = Math.round(units * Math.min(0.5, b.refund_rate * refundMul));
        const refund_amount_usd = +(refund_units * price_usd).toFixed(2);

        rows.push({
          date: iso,
          market: m.code,
          sku: s.id,
          units_sold: units,
          revenue_usd,
          ad_spend_usd,
          ad_clicks,
          ad_impressions,
          cogs_usd,
          fba_fees_usd,
          refund_units,
          refund_amount_usd,
        });
      });
    });
  }

  window.MOCK = {
    generated_at: "2026-06-03T08:00:00Z",
    today: "2026-06-03",
    markets: MARKETS,
    skus: SKUS,
    rows,
  };
})();
