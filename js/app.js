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
    const m = window.DERIVE.grossMargin(rows).sort((a, b) => a.margin_pct - b.margin_pct);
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
  // No "magic" — every callout is a derivation the user could re-run themselves.
  // -------------------------------------------------------------------------
  function renderAiSidebar(rows) {
    const callouts = [];

    // 1. ACoS drift detector
    const ads = window.DERIVE.aggregateAds(rows);
    const driftSku = ads.skuRollup
      .filter((x) => x.spend > 50)
      .sort((a, b) => b.acos - a.acos)[0];
    if (driftSku && driftSku.acos > 0.28) {
      callouts.push({
        who: "AmazonOps AI",
        tone: "alert",
        body: `<b>${skuName(driftSku.sku)}</b> 在${marketLabel()}过去 30 天 ACoS = <b>${fmtPct(driftSku.acos)}</b>，明显高于 22% 基线。建议先看广告组预算分配 / 关键词出价。`,
      });
    }

    // 2. Refund spike detector — last 7 days only, so a recent spike isn't diluted
    //    by 30 days of normal refund activity.
    const today = new Date(window.MOCK.today + "T00:00:00Z");
    const recentRows = rows.filter((r) => {
      const days_ago = Math.round((today - new Date(r.date + "T00:00:00Z")) / 86400000);
      return days_ago < 7;
    });
    const margin7 = window.DERIVE.grossMargin(recentRows);
    const refundSku = margin7
      .map((x) => ({ ...x, refund_share: x.revenue > 0 ? x.refunds / x.revenue : 0 }))
      .sort((a, b) => b.refund_share - a.refund_share)[0];
    if (refundSku && refundSku.refund_share > 0.05 && refundSku.revenue > 100) {
      callouts.push({
        who: "AmazonOps AI",
        tone: "alert",
        body: `<b>${skuName(refundSku.sku)}</b> 在${marketLabel()}近 7 天退款占比 = <b>${fmtPct(refundSku.refund_share)}</b>，明显高于历史。可以拉一下最近 5 天的差评 / 退款理由。`,
      });
    }

    // 3. Listing drift detector (units 7d vs prev 7d)
    const list = window.DERIVE.listingsRollup(rows);
    const dropSku = list.filter((x) => x.prev7_units > 20).sort((a, b) => a.drift - b.drift)[0];
    if (dropSku && dropSku.drift < -0.30) {
      callouts.push({
        who: "DataAnalyst AI",
        tone: "warn",
        body: `<b>${skuName(dropSku.sku)}</b> 在${marketLabel()}近 7 天销量 ${fmtSignedPct(dropSku.drift)}（vs 前 7 天）。先看是否丢 Buy Box 或竞品降价。`,
      });
    }

    // 4. Always-on context line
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
