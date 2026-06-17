// =============================================================================
// DERIVATIONS — pure functions over window.MOCK.rows.
// Every panel reads through these so metrics reconcile across views.
// =============================================================================

window.DERIVE = (function () {
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);

  // -------------------------------------------------------------------------
  // 1. Market filter — the single point that scopes every other derivation.
  // -------------------------------------------------------------------------
  function filterByMarket(rows, market) {
    if (!market || market === "ALL") return rows;
    return rows.filter((r) => r.market === market);
  }

  // -------------------------------------------------------------------------
  // 2. Ad aggregation — daily series + per-SKU ACoS / ROAS.
  // -------------------------------------------------------------------------
  function aggregateAds(rows) {
    const byDay = {};
    rows.forEach((r) => {
      if (!byDay[r.date]) byDay[r.date] = { date: r.date, spend: 0, revenue: 0, clicks: 0, impressions: 0 };
      byDay[r.date].spend += r.ad_spend_usd;
      byDay[r.date].revenue += r.revenue_usd;
      byDay[r.date].clicks += r.ad_clicks;
      byDay[r.date].impressions += r.ad_impressions;
    });
    const series = Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));

    const bySku = {};
    rows.forEach((r) => {
      if (!bySku[r.sku]) bySku[r.sku] = { sku: r.sku, spend: 0, revenue: 0, units: 0 };
      bySku[r.sku].spend += r.ad_spend_usd;
      bySku[r.sku].revenue += r.revenue_usd;
      bySku[r.sku].units += r.units_sold;
    });
    const skuRollup = Object.values(bySku).map((x) => ({
      ...x,
      acos: x.revenue > 0 ? x.spend / x.revenue : 0,
      roas: x.spend > 0 ? x.revenue / x.spend : 0,
    }));

    return {
      series,
      skuRollup,
      total_spend: sum(series.map((s) => s.spend)),
      total_revenue: sum(series.map((s) => s.revenue)),
    };
  }

  // -------------------------------------------------------------------------
  // 3. Gross margin — revenue minus COGS, FBA fees, ad spend, refunds, per SKU.
  // -------------------------------------------------------------------------
  function grossMargin(rows) {
    const bySku = {};
    rows.forEach((r) => {
      if (!bySku[r.sku]) bySku[r.sku] = { sku: r.sku, revenue: 0, cogs: 0, fba: 0, ads: 0, refunds: 0, units: 0 };
      bySku[r.sku].revenue += r.revenue_usd;
      bySku[r.sku].cogs += r.cogs_usd;
      bySku[r.sku].fba += r.fba_fees_usd;
      bySku[r.sku].ads += r.ad_spend_usd;
      bySku[r.sku].refunds += r.refund_amount_usd;
      bySku[r.sku].units += r.units_sold;
    });
    return Object.values(bySku).map((x) => {
      const margin = x.revenue - x.cogs - x.fba - x.ads - x.refunds;
      const margin_pct = x.revenue > 0 ? margin / x.revenue : 0;
      return { ...x, margin, margin_pct };
    });
  }

  // -------------------------------------------------------------------------
  // 4. Monthly reconciliation — current month rollup of revenue / fees / refunds / net.
  // -------------------------------------------------------------------------
  function monthlyReconciliation(rows, monthIso) {
    const month = monthIso || (window.MOCK.today.slice(0, 7));
    const inMonth = rows.filter((r) => r.date.startsWith(month));
    const revenue = sum(inMonth.map((r) => r.revenue_usd));
    const cogs = sum(inMonth.map((r) => r.cogs_usd));
    const fba = sum(inMonth.map((r) => r.fba_fees_usd));
    const ads = sum(inMonth.map((r) => r.ad_spend_usd));
    const refunds = sum(inMonth.map((r) => r.refund_amount_usd));
    const refund_units = sum(inMonth.map((r) => r.refund_units));
    const units = sum(inMonth.map((r) => r.units_sold));
    const net = revenue - cogs - fba - ads - refunds;
    return {
      month,
      revenue, cogs, fba, ads, refunds, refund_units, units, net,
      margin_pct: revenue > 0 ? net / revenue : 0,
    };
  }

  // -------------------------------------------------------------------------
  // 5. Listings rollup — top SKUs by revenue, with a buy-box / drift flag.
  // -------------------------------------------------------------------------
  function listingsRollup(rows) {
    const bySku = {};
    rows.forEach((r) => {
      if (!bySku[r.sku]) bySku[r.sku] = { sku: r.sku, revenue: 0, units: 0, last7_units: 0, prev7_units: 0 };
      bySku[r.sku].revenue += r.revenue_usd;
      bySku[r.sku].units += r.units_sold;
    });
    // 7d vs prior 7d for drift flag
    const today = window.MOCK.today;
    const todayDate = new Date(today + "T00:00:00Z");
    rows.forEach((r) => {
      const days_ago = Math.round((todayDate - new Date(r.date + "T00:00:00Z")) / 86400000);
      if (days_ago < 7) bySku[r.sku].last7_units += r.units_sold;
      else if (days_ago < 14) bySku[r.sku].prev7_units += r.units_sold;
    });
    return Object.values(bySku).map((x) => {
      const drift = x.prev7_units > 0 ? (x.last7_units - x.prev7_units) / x.prev7_units : 0;
      return { ...x, drift };
    }).sort((a, b) => b.revenue - a.revenue);
  }

  return { filterByMarket, aggregateAds, grossMargin, monthlyReconciliation, listingsRollup };
})();
