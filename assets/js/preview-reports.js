/**
 * ============================================================================
 * VastraFlow – Interactive Preview Module 9: Business Reports & Analytics
 * File: assets/js/preview-reports.js
 * Mirrors:
 *   - modules/reports/index.php
 *   - assets/js/reports.js
 * ============================================================================
 */

(function (window) {
  'use strict';

  const state = {
    period: 'monthly', // 'daily' | 'weekly' | 'monthly' | 'all' | 'custom'
    customFrom: '',
    customTo: '',
  };

  function toISODate(d) {
    return d.toISOString().slice(0, 10);
  }

  function daysAgoISO(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return toISODate(d);
  }

  function formatShortDate(iso) {
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }

  function resolveRange() {
    const today = toISODate(new Date());
    if (state.period === 'daily') {
      return { start: today, end: today, label: `Daily Sales Report (${formatShortDate(today)})` };
    }
    if (state.period === 'weekly') {
      return { start: daysAgoISO(6), end: today, label: 'Weekly Sales Report (Last 7 Days)' };
    }
    if (state.period === 'all') {
      return { start: '2000-01-01', end: today, label: 'All-Time Business Report' };
    }
    if (state.period === 'custom') {
      let s = state.customFrom || daysAgoISO(29);
      let e = state.customTo || today;
      if (s > e) [s, e] = [e, s];
      return { start: s, end: e, label: `Custom Report (${formatShortDate(s)} – ${formatShortDate(e)})` };
    }
    return { start: daysAgoISO(29), end: today, label: 'Monthly Sales Report (Last 30 Days)' };
  }

  function render(container, db, onGoToPurchases) {
    if (!container) return;

    const esc = window.VastraFlow.escapeHTML;
    const fmt = window.VastraFlow.formatINR;
    const range = resolveRange();

    const filteredSales = db.sales.filter((s) => {
      const day = String(s.sale_date || '').slice(0, 10);
      return day >= range.start && day <= range.end;
    });
    const saleMap = new Map(filteredSales.map((s) => [s.id, s]));

    const filteredReturns = db.returns.filter((r) => {
      const day = String(r.return_date || '').slice(0, 10);
      return day >= range.start && day <= range.end;
    });

    const totalBilled = filteredSales.reduce((sum, s) => sum + Number(s.grand_total || 0), 0);
    const totalGst = filteredSales.reduce((sum, s) => sum + Number(s.gst_amount || 0), 0);
    const totalDiscount = filteredSales.reduce((sum, s) => sum + Number(s.discount_amount || 0), 0);
    const periodRefunds = filteredReturns.reduce((sum, r) => sum + Number(r.refund_amount || 0), 0);

    const varMap = new Map(db.product_variants.map((v) => [v.id, v]));
    const catMap = new Map(db.categories.map((c) => [c.id, c]));

    // Aggregate COGS, Net Revenue, Daily Trend & Product Performance
    let unitsSold = 0;
    let totalCogs = 0;
    let netTaxableSales = 0;
    const dayAgg = new Map();
    const prodAgg = new Map();

    db.products
      .filter((p) => p.status === 'active')
      .forEach((p) => {
        const stock = db.product_variants
          .filter((v) => v.product_id === p.id)
          .reduce((s, v) => s + Number(v.stock_quantity || 0), 0);
        prodAgg.set(p.id, {
          product_code: p.product_code,
          product_name: p.name,
          category_name: catMap.get(p.category_id)?.name || 'Apparel',
          units_sold: 0,
          net_revenue: 0,
          total_cogs: 0,
          current_stock: stock,
        });
      });

    db.sale_items.forEach((si) => {
      const sale = saleMap.get(si.sale_id);
      if (!sale) return;

      const sub = Number(sale.subtotal || 0);
      const disc = Number(sale.discount_amount || 0);
      const discFactor = sub > 0 ? Math.max(0, (sub - disc) / sub) : 1;

      const qty = Number(si.quantity || 0);
      const itemNet = Number(si.line_total || 0) * discFactor;
      const itemCogs = qty * Number(si.cost_price_snapshot || 0);

      unitsSold += qty;
      netTaxableSales += itemNet;
      totalCogs += itemCogs;

      const day = String(sale.sale_date || '').slice(0, 10);
      if (!dayAgg.has(day)) dayAgg.set(day, { sales: 0, cogs: 0 });
      const dEntry = dayAgg.get(day);
      dEntry.sales += itemNet;
      dEntry.cogs += itemCogs;

      const variant = varMap.get(si.variant_id);
      if (variant && prodAgg.has(variant.product_id)) {
        const pEntry = prodAgg.get(variant.product_id);
        pEntry.units_sold += qty;
        pEntry.net_revenue += itemNet;
        pEntry.total_cogs += itemCogs;
      }
    });

    const estGrossProfit = Math.round((netTaxableSales - totalCogs) * 100) / 100;
    const grossMarginPct = netTaxableSales > 0 ? Math.round((estGrossProfit / netTaxableSales) * 1000) / 10 : 0;

    const trendData = Array.from(dayAgg.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, val]) => ({
        label: formatShortDate(day),
        sales: Math.round(val.sales * 100) / 100,
        profit: Math.round((val.sales - val.cogs) * 100) / 100,
      }));

    // Payment method distribution
    const payMap = new Map();
    filteredSales.forEach((s) => {
      const method = s.payment_method || 'UPI';
      if (!payMap.has(method)) payMap.set(method, { method, orders: 0, amount: 0 });
      const entry = payMap.get(method);
      entry.orders += 1;
      entry.amount = Math.round((entry.amount + Number(s.grand_total || 0)) * 100) / 100;
    });
    const paymentBreakdown = Array.from(payMap.values()).sort((a, b) => b.amount - a.amount);

    const productPerformance = Array.from(prodAgg.values()).sort(
      (a, b) => b.units_sold - a.units_sold || b.net_revenue - a.net_revenue
    );

    const activeProdMap = new Map(db.products.filter((p) => p.status === 'active').map((p) => [p.id, p]));
    const lowStockList = db.product_variants
      .filter((v) => activeProdMap.has(v.product_id) && Number(v.stock_quantity) <= Number(v.low_stock_threshold))
      .map((v) => {
        const p = activeProdMap.get(v.product_id);
        return {
          ...v,
          product_name: p.name,
          purchase_price: Number(p.purchase_price || 0),
          category_name: catMap.get(p.category_id)?.name || 'Apparel',
        };
      })
      .sort((a, b) => Number(a.stock_quantity) - Number(b.stock_quantity) || a.product_name.localeCompare(b.product_name));

    const fromInputVal = range.start === '2000-01-01' ? daysAgoISO(29) : range.start;

    container.innerHTML = `
      <div class="vf-page-header vf-no-print">
        <div>
          <h2 class="vf-page-title">Business Reports &amp; Analytics</h2>
          <p class="vf-page-subtitle">${esc(range.label)} &middot; Live revenue, COGS gross profit, product performance &amp; reorder alerts.</p>
        </div>
        <div class="d-flex gap-2">
          <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewExportCsv">Export Product CSV</button>
          <button type="button" class="btn vf-btn-primary btn-sm" id="vfPreviewPrintReport">Print Report</button>
        </div>
      </div>

      <section class="vf-card mb-4 vf-no-print">
        <div class="vf-card-body py-3">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div class="vf-segmented" role="group" aria-label="Report period">
              <button type="button" class="vf-segmented-btn ${state.period === 'daily' ? 'is-active' : ''}" data-rep-period="daily">Daily</button>
              <button type="button" class="vf-segmented-btn ${state.period === 'weekly' ? 'is-active' : ''}" data-rep-period="weekly">Weekly</button>
              <button type="button" class="vf-segmented-btn ${state.period === 'monthly' ? 'is-active' : ''}" data-rep-period="monthly">Monthly</button>
              <button type="button" class="vf-segmented-btn ${state.period === 'all' ? 'is-active' : ''}" data-rep-period="all">All Time</button>
            </div>

            <div class="d-flex flex-wrap align-items-center gap-2">
              <input type="date" class="form-control form-control-sm vf-mono" id="vfPreviewRepFrom" value="${esc(fromInputVal)}" aria-label="Start date">
              <span class="small text-muted">to</span>
              <input type="date" class="form-control form-control-sm vf-mono" id="vfPreviewRepTo" value="${esc(range.end)}" aria-label="End date">
              <button type="button" class="btn vf-btn-secondary btn-sm" id="vfPreviewRepApply">Apply Range</button>
            </div>
          </div>
        </div>
      </section>

      <section class="vf-kpi-grid mb-4" aria-label="Financial KPIs">
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Total Billed Revenue</div>
          <div class="vf-kpi-value">${esc(fmt(totalBilled))}</div>
          <div class="vf-kpi-meta">${filteredSales.length} invoices &middot; GST ${esc(fmt(totalGst))}</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Estimated Gross Profit</div>
          <div class="vf-kpi-value vf-status-ok">${esc(fmt(estGrossProfit))}</div>
          <div class="vf-kpi-meta">Gross margin ${grossMarginPct.toFixed(1)}% on net sales</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Cost of Goods Sold (COGS)</div>
          <div class="vf-kpi-value">${esc(fmt(totalCogs))}</div>
          <div class="vf-kpi-meta">${unitsSold} garment units sold</div>
        </div>
        <div class="vf-kpi-card">
          <div class="vf-kpi-label">Refunds &amp; Discounts</div>
          <div class="vf-kpi-value ${periodRefunds > 0 ? 'vf-status-warn' : ''}">${esc(fmt(periodRefunds))}</div>
          <div class="vf-kpi-meta">Discounts granted: ${esc(fmt(totalDiscount))}</div>
        </div>
      </section>

      <div class="row g-4 mb-4">
        <div class="col-lg-8">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Net Sales vs. Estimated Gross Profit</h3>
                <div class="small text-muted">Computed using <span class="vf-mono">sale_items.cost_price_snapshot</span> per sold garment</div>
              </div>
            </div>
            <div class="vf-card-body">
              <div class="vf-chart-box">
                <canvas id="vfReportProfitChart" aria-label="Revenue versus Gross Profit chart"></canvas>
              </div>
            </div>
          </section>
        </div>
        <div class="col-lg-4">
          <section class="vf-card h-100">
            <div class="vf-card-header">
              <div>
                <h3 class="vf-card-title">Revenue by Payment Mode</h3>
                <div class="small text-muted">Cash, UPI, Card, and Split collections</div>
              </div>
            </div>
            <div class="vf-card-body">
              <div class="vf-chart-box">
                <canvas id="vfReportPaymentChart" aria-label="Revenue by payment method chart"></canvas>
              </div>
            </div>
          </section>
        </div>
      </div>

      <section class="vf-card mb-4">
        <div class="vf-card-header">
          <div>
            <h3 class="vf-card-title">Best-Selling Products &amp; Product Performance</h3>
            <div class="small text-muted">Ranked by units sold during the selected reporting window</div>
          </div>
          <span class="small text-muted vf-mono">${productPerformance.length} active garments</span>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th class="text-end">Units Sold</th>
                <th class="text-end">Net Revenue</th>
                <th class="text-end">COGS</th>
                <th class="text-end">Est. Profit</th>
                <th class="text-end">Margin</th>
                <th class="text-end">In Stock</th>
              </tr>
            </thead>
            <tbody>
              ${productPerformance
                .map((pp) => {
                  const profit = Math.round((pp.net_revenue - pp.total_cogs) * 100) / 100;
                  const margin = pp.net_revenue > 0 ? Math.round((profit / pp.net_revenue) * 1000) / 10 : 0;
                  return `
                    <tr>
                      <td>
                        <div class="fw-medium">${esc(pp.product_name)}</div>
                        <div class="small text-muted vf-mono">${esc(pp.product_code)}</div>
                      </td>
                      <td class="text-muted">${esc(pp.category_name)}</td>
                      <td class="text-end vf-mono fw-medium">${pp.units_sold}</td>
                      <td class="text-end vf-mono">${esc(fmt(pp.net_revenue))}</td>
                      <td class="text-end vf-mono text-muted">${esc(fmt(pp.total_cogs))}</td>
                      <td class="text-end vf-mono ${profit > 0 ? 'vf-status-ok' : 'text-muted'}">${esc(fmt(profit))}</td>
                      <td class="text-end vf-mono">${margin.toFixed(1)}%</td>
                      <td class="text-end vf-mono">${pp.current_stock}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="vf-card">
        <div class="vf-card-header">
          <div>
            <h3 class="vf-card-title">Low-Stock Reorder Report</h3>
            <div class="small text-muted">Active size &amp; colour variants currently at or below reorder threshold</div>
          </div>
          <button type="button" class="btn vf-btn-secondary btn-sm vf-no-print" id="vfPreviewRepRestockBtn">
            Open Purchase Management
          </button>
        </div>
        <div class="vf-table-wrap">
          <table class="vf-table">
            <thead>
              <tr>
                <th>Garment &amp; SKU</th>
                <th>Category</th>
                <th>Size / Colour</th>
                <th class="text-end">In Stock</th>
                <th class="text-end">Min</th>
                <th class="text-end">Suggested Order</th>
                <th class="text-end">Est. Restock Cost</th>
              </tr>
            </thead>
            <tbody>
              ${
                lowStockList.length === 0
                  ? '<tr><td colspan="7" class="vf-empty-state">All active garment variants are adequately stocked.</td></tr>'
                  : lowStockList
                      .map((ls) => {
                        const stock = Number(ls.stock_quantity);
                        const min = Number(ls.low_stock_threshold);
                        const suggest = Math.max(10, min * 3) - stock;
                        const estCost = Math.round(suggest * ls.purchase_price * 100) / 100;
                        return `
                          <tr>
                            <td>
                              <div class="fw-medium">${esc(ls.product_name)}</div>
                              <div class="small text-muted vf-mono">${esc(ls.sku_variant)}</div>
                            </td>
                            <td class="text-muted">${esc(ls.category_name)}</td>
                            <td>
                              <span class="vf-mono fw-medium">${esc(ls.size)}</span>
                              <span class="text-muted">&middot;</span>
                              <span class="vf-swatch" style="background:${esc(ls.colour_hex)};"></span>
                              ${esc(ls.colour)}
                            </td>
                            <td class="text-end vf-mono ${stock === 0 ? 'vf-status-danger' : 'vf-status-warn'}">${stock}</td>
                            <td class="text-end vf-mono text-muted">${min}</td>
                            <td class="text-end vf-mono fw-medium">+${suggest}</td>
                            <td class="text-end vf-mono">${esc(fmt(estCost))}</td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    if (window.VastraFlowReports) {
      window.VastraFlowReports.mount({ trend: trendData, payments: paymentBreakdown });
    }

    container.querySelectorAll('[data-rep-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.period = btn.getAttribute('data-rep-period');
        render(container, db, onGoToPurchases);
      });
    });

    document.getElementById('vfPreviewRepApply')?.addEventListener('click', () => {
      state.customFrom = document.getElementById('vfPreviewRepFrom')?.value || '';
      state.customTo = document.getElementById('vfPreviewRepTo')?.value || '';
      state.period = 'custom';
      render(container, db, onGoToPurchases);
    });

    document.getElementById('vfPreviewPrintReport')?.addEventListener('click', () => window.print());

    document.getElementById('vfPreviewExportCsv')?.addEventListener('click', () => {
      if (!window.VastraFlowReports) return;
      const headers = ['Code', 'Product', 'Category', 'Units Sold', 'Net Revenue (INR)', 'COGS (INR)', 'Est. Profit (INR)', 'Margin %', 'In Stock'];
      const rows = productPerformance.map((pp) => {
        const profit = Math.round((pp.net_revenue - pp.total_cogs) * 100) / 100;
        const margin = pp.net_revenue > 0 ? Math.round((profit / pp.net_revenue) * 1000) / 10 : 0;
        return [
          pp.product_code,
          pp.product_name,
          pp.category_name,
          pp.units_sold,
          pp.net_revenue.toFixed(2),
          pp.total_cogs.toFixed(2),
          profit.toFixed(2),
          margin.toFixed(1) + '%',
          pp.current_stock,
        ];
      });
      window.VastraFlowReports.exportCSV(`storetrack-report-${state.period}.csv`, headers, rows);
      window.VastraFlow.toast('Product performance CSV exported.');
    });

    document.getElementById('vfPreviewRepRestockBtn')?.addEventListener('click', () => {
      if (onGoToPurchases) onGoToPurchases();
    });
  }

  window.VastraFlowPreviewReports = {
    render,
    resetToMonthly() {
      state.period = 'monthly';
    },
  };
})(window);
