// =============================================================================
// APP — wires the market switcher to all four panels + AI sidebar.
// =============================================================================

(function () {
  const skuName = (id) => (window.MOCK.skus.find((s) => s.id === id) || {}).name || id;
  const fmtUsd = (v) => "$" + (v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
  const fmtUsd2 = (v) => "$" + (v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = (v) => (v * 100).toFixed(1) + "%";
  const fmtSignedPct = (v) => (v >= 0 ? "+" : "") + (v * 100).toFixed(1) + "%";

  let currentMarket = "ALL";
  let adChart = null;

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.from(document.querySelectorAll(sel)); }

  function render() {
    const rows = window.DERIVE.filterByMarket(window.MOCK.rows, currentMarket);
    renderHeader(rows);
    renderListings(rows);
    renderAds(rows);
    renderMargin(rows);
    renderRecon(rows);
    renderAiSidebar(rows);
  }

  function renderHeader(rows) {
    const recon = window.DERIVE.monthlyReconciliation(rows);
    $("#kpi-revenue").textContent = fmtUsd(recon.revenue);
    $("#kpi-net").textContent = fmtUsd(recon.net);
    $("#kpi-margin").textContent = fmtPct(recon.margin_pct);
    $("#kpi-units").textContent = recon.units.toLocaleString();
  }

  function renderListings(rows) {
    const list = window.DERIVE.listingsRollup(rows).slice(0, 6);
    const tbody = $("#listings-body");
    tbody.innerHTML = list.map((x) => `
      <tr>
        <td>
          <div class="sku-cell">
            <div class="sku-thumb sku-thumb-${x.sku.slice(-1)}"></div>
            <div>
              <div class="sku-name">${skuName(x.sku)}</div>
              <div class="sku-id">${x.sku}</div>
            </div>
          </div>
        </td>
        <td class="num">${x.units.toLocaleString()}</td>
        <td class="num">${fmtUsd(x.revenue)}</td>
        <td class="num ${x.drift >= 0 ? "good" : "bad"}">${fmtSignedPct(x.drift)}</td>
      </tr>
    `).join("");
  }

  function renderAds(rows) {
    const ads = window.DERIVE.aggregateAds(rows);
    $("#ads-spend").textContent = fmtUsd(ads.total_spend);
    const totalAcos = ads.total_revenue > 0 ? ads.total_spend / ads.total_revenue : 0;
    $("#ads-acos").textContent = fmtPct(totalAcos);

    const ctx = $("#ads-chart").getContext("2d");
    if (adChart) adChart.destroy();
    adChart = new Chart(ctx, {
      type: "line",
      data: {
        labels: ads.series.map((s) => s.date.slice(5)),
        datasets: [
          {
            label: "广告花费 (USD)",
            data: ads.series.map((s) => s.spend),
            borderColor: "#5b8def",
            backgroundColor: "rgba(91, 141, 239, 0.12)",
            tension: 0.32,
            fill: true,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: "销售额 (USD)",
            data: ads.series.map((s) => s.revenue),
            borderColor: "#37b67c",
            backgroundColor: "rgba(55, 182, 124, 0.08)",
            tension: 0.32,
            fill: false,
            pointRadius: 0,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 11 } } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 }, maxRotation: 0, autoSkip: true } },
          y: { grid: { color: "#eef1f6" }, ticks: { font: { size: 10 }, callback: (v) => "$" + v } },
        },
      },
    });

    // SKU ACoS table (top 5 by spend)
    const top = ads.skuRollup.sort((a, b) => b.spend - a.spend).slice(0, 5);
    $("#ads-sku-body").innerHTML = top.map((x) => {
      const acosClass = x.acos > 0.30 ? "bad" : (x.acos > 0.22 ? "warn" : "good");
      return `
        <tr>
          <td>${skuName(x.sku)}</td>
          <td class="num">${fmtUsd(x.spend)}</td>
          <td class="num ${acosClass}">${fmtPct(x.acos)}</td>
          <td class="num">${x.roas.toFixed(2)}x</td>
        </tr>`;
    }).join("");
  }

  function renderMargin(rows) {
    // Scope to month-to-date so margin and monthly-recon panels share a window.
    // (trace P2: the two panels MUST reconcile at default render, not just in
    // the README's same-input smoke test.)
    const month = window.MOCK.today.slice(0, 7);
    const monthRows = rows.filter((r) => r.date.startsWith(month));
    const m = window.DERIVE.grossMargin(monthRows).sort((a, b) => a.margin_pct - b.margin_pct);
    $("#margin-body").innerHTML = m.map((x) => {
      const cls = x.margin_pct < 0.05 ? "bad" : (x.margin_pct < 0.15 ? "warn" : "good");
      return `
        <tr>
          <td>${skuName(x.sku)}</td>
          <td class="num">${fmtUsd(x.revenue)}</td>
          <td class="num">${fmtUsd(x.cogs + x.fba + x.ads + x.refunds)}</td>
          <td class="num ${cls}"><b>${fmtUsd(x.margin)}</b></td>
          <td class="num ${cls}">${fmtPct(x.margin_pct)}</td>
        </tr>`;
    }).join("");
  }

  function renderRecon(rows) {
    const r = window.DERIVE.monthlyReconciliation(rows);
    $("#recon-month").textContent = r.month;
    $("#recon-revenue").textContent = fmtUsd2(r.revenue);
    $("#recon-cogs").textContent = "-" + fmtUsd2(r.cogs);
    $("#recon-fba").textContent = "-" + fmtUsd2(r.fba);
    $("#recon-ads").textContent = "-" + fmtUsd2(r.ads);
    $("#recon-refunds").textContent = "-" + fmtUsd2(r.refunds);
    $("#recon-net").textContent = fmtUsd2(r.net);
    $("#recon-margin-pct").textContent = fmtPct(r.margin_pct);
    $("#recon-refund-units").textContent = r.refund_units.toLocaleString();
  }

  // -------------------------------------------------------------------------
  // AI SIDEBAR — annotations are derived from the same rows.
  //
  // Detection works at (market, sku) granularity over a recent-7d vs prior-7d
  // window so the seeded drift stories surface stably even on the default
  // ALL-markets view (trace P3). Each callout names the market it found.
  //
  // Three detector categories, one callout each (best-evidence per category):
  //   1. ACoS drift          — biggest 7d-vs-prior-7d ACoS jump
  //   2. Refund spike        — biggest 7d-vs-prior-7d refund-rate jump
  //   3. Listing units drop  — biggest 7d-vs-prior-7d unit drop
  // -------------------------------------------------------------------------
  function renderAiSidebar(rows) {
    const today = new Date(window.MOCK.today + "T00:00:00Z");
    const daysAgo = (iso) => Math.round((today - new Date(iso + "T00:00:00Z")) / 86400000);

    // Bucket rows into recent-7d and prior-7d, keyed by (market, sku).
    const buckets = {}; // "MARKET|SKU" -> {recent:{...}, prior:{...}}
    rows.forEach((r) => {
      const k = `${r.market}|${r.sku}`;
      const da = daysAgo(r.date);
      let bucket = null;
      if (da < 7) bucket = "recent";
      else if (da < 14) bucket = "prior";
      if (!bucket) return;
      if (!buckets[k]) buckets[k] = { market: r.market, sku: r.sku, recent: zeroAgg(), prior: zeroAgg() };
      const b = buckets[k][bucket];
      b.units    += r.units_sold;
      b.revenue  += r.revenue_usd;
      b.spend    += r.ad_spend_usd;
      b.refunds  += r.refund_amount_usd;
    });

    function zeroAgg() { return { units: 0, revenue: 0, spend: 0, refunds: 0 }; }
    const cells = Object.values(buckets);
    const callouts = [];

    // 1. ACoS jump (recent_acos − prior_acos). Floor on prior revenue so we
    //    don't fire on noise from a near-zero baseline.
    const acosCandidates = cells
      .filter((c) => c.prior.revenue > 200 && c.recent.revenue > 200)
      .map((c) => ({
        ...c,
        recent_acos: c.recent.spend / c.recent.revenue,
        prior_acos:  c.prior.spend  / c.prior.revenue,
      }))
      .map((c) => ({ ...c, delta: c.recent_acos - c.prior_acos }))
      .sort((a, b) => b.delta - a.delta);
    const acosTop = acosCandidates[0];
    if (acosTop && acosTop.delta > 0.04) {
      callouts.push({
        who: "AmazonOps AI",
        tone: "alert",
        body: `<b>${skuName(acosTop.sku)}</b> 在 <b>${marketName(acosTop.market)}</b> 近 7 天 ACoS = <b>${fmtPct(acosTop.recent_acos)}</b>（前 7 天 ${fmtPct(acosTop.prior_acos)}），抬升 ${fmtSignedPct(acosTop.delta)}。先看广告组预算分配 / 关键词出价。`,
      });
    }

    // 2. Refund rate jump (recent_share − prior_share).
    const refundCandidates = cells
      .filter((c) => c.prior.revenue > 200 && c.recent.revenue > 200)
      .map((c) => ({
        ...c,
        recent_share: c.recent.refunds / c.recent.revenue,
        prior_share:  c.prior.refunds  / c.prior.revenue,
      }))
      .map((c) => ({ ...c, delta: c.recent_share - c.prior_share }))
      .sort((a, b) => b.delta - a.delta);
    const refundTop = refundCandidates[0];
    if (refundTop && refundTop.delta > 0.02) {
      callouts.push({
        who: "AmazonOps AI",
        tone: "alert",
        body: `<b>${skuName(refundTop.sku)}</b> 在 <b>${marketName(refundTop.market)}</b> 近 7 天退款占比 = <b>${fmtPct(refundTop.recent_share)}</b>（前 7 天 ${fmtPct(refundTop.prior_share)}），上升 ${fmtSignedPct(refundTop.delta)}。可以拉差评 / 退款理由。`,
      });
    }

    // 3. Listing units drop (recent_units / prior_units − 1).
    const dropCandidates = cells
      .filter((c) => c.prior.units > 20)
      .map((c) => ({
        ...c,
        drift: (c.recent.units - c.prior.units) / c.prior.units,
      }))
      .sort((a, b) => a.drift - b.drift);
    const dropTop = dropCandidates[0];
    if (dropTop && dropTop.drift < -0.25) {
      callouts.push({
        who: "DataAnalyst AI",
        tone: "warn",
        body: `<b>${skuName(dropTop.sku)}</b> 在 <b>${marketName(dropTop.market)}</b> 近 7 天销量 ${fmtSignedPct(dropTop.drift)}（${dropTop.prior.units} → ${dropTop.recent.units} 件）。先看是否丢 Buy Box 或竞品降价。`,
      });
    }

    // Always-on context line — month-to-date.
    const recon = window.DERIVE.monthlyReconciliation(rows);
    callouts.push({
      who: "DataAnalyst AI",
      tone: "info",
      body: `本月（${recon.month}）目前净利 <b>${fmtUsd(recon.net)}</b>，毛利率 <b>${fmtPct(recon.margin_pct)}</b>。点任一 SKU 我可以拆细。`,
    });

    $("#ai-callouts").innerHTML = callouts.map((c) => `
      <div class="ai-callout ai-${c.tone}">
        <div class="ai-who">${c.who}</div>
        <div class="ai-body">${c.body}</div>
      </div>`).join("");
  }

  function marketName(code) {
    const m = window.MOCK.markets.find((x) => x.code === code);
    return m ? m.label : code;
  }

  function marketLabel() {
    if (currentMarket === "ALL") return "全市场";
    const m = window.MOCK.markets.find((x) => x.code === currentMarket);
    return m ? m.label : currentMarket;
  }

  function bindMarketSwitcher() {
    $$(".market-tab").forEach((el) => {
      el.addEventListener("click", () => {
        $$(".market-tab").forEach((x) => x.classList.remove("active"));
        el.classList.add("active");
        currentMarket = el.dataset.market;
        render();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindMarketSwitcher();
    render();
  });
})();
