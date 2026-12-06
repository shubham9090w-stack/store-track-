/**
 * ============================================================================
 * VastraFlow – Module 9: Business Reports Charts & CSV Export
 * File: assets/js/reports.js
 * Shared by:
 *   - XAMPP PHP page (modules/reports/index.php)
 *   - Live HTML Preview (assets/js/preview-reports.js)
 * ============================================================================
 */

(function (window, document) {
  'use strict';

  let profitChart = null;
  let paymentChart = null;

  function destroy() {
    if (profitChart) {
      profitChart.destroy();
      profitChart = null;
    }
    if (paymentChart) {
      paymentChart.destroy();
      paymentChart = null;
    }
  }

  function formatCompactINR(val) {
    const n = Number(val) || 0;
    if (n >= 100000) return '₹' + (n / 100000).toFixed(1) + 'L';
    if (n >= 1000) return '₹' + (n / 1000).toFixed(1) + 'k';
    return '₹' + n.toFixed(0);
  }

  function mount(payload) {
    destroy();
    if (!window.Chart || !payload) return;

    const fmt = window.VastraFlow ? window.VastraFlow.formatINR : (v) => '₹' + Number(v || 0).toFixed(2);
    const trend = Array.isArray(payload.trend) ? payload.trend : [];
    const payments = Array.isArray(payload.payments) ? payload.payments : [];

    const profitCanvas = document.getElementById('vfReportProfitChart');
    if (profitCanvas) {
      profitChart = new window.Chart(profitCanvas, {
        type: 'bar',
        data: {
          labels: trend.length ? trend.map((t) => t.label) : ['No Sales'],
          datasets: [
            {
              label: 'Net Sales (₹)',
              data: trend.length ? trend.map((t) => t.sales) : [0],
              backgroundColor: 'rgba(15, 23, 42, 0.85)',
              borderRadius: 4,
              maxBarThickness: 28,
            },
            {
              label: 'Est. Gross Profit (₹)',
              data: trend.length ? trend.map((t) => t.profit) : [0],
              backgroundColor: '#0D9488',
              borderRadius: 4,
              maxBarThickness: 28,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'top',
              align: 'end',
              labels: { boxWidth: 12, font: { family: 'DM Sans', size: 12 } },
            },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.dataset.label}: ${fmt(ctx.parsed.y)}`,
              },
            },
          },
          scales: {
            x: { grid: { display: false } },
            y: {
              beginAtZero: true,
              grid: { color: '#E2E8F0' },
              ticks: { callback: (v) => formatCompactINR(v) },
            },
          },
        },
      });
    }

    const payCanvas = document.getElementById('vfReportPaymentChart');
    if (payCanvas) {
      const palette = ['#0D9488', '#0F172A', '#3B82F6', '#64748B'];
      paymentChart = new window.Chart(payCanvas, {
        type: 'bar',
        data: {
          labels: payments.length ? payments.map((p) => `${p.method} (${p.orders})`) : ['No Data'],
          datasets: [
            {
              label: 'Revenue (₹)',
              data: payments.length ? payments.map((p) => p.amount) : [0],
              backgroundColor: payments.length ? payments.map((_, i) => palette[i % palette.length]) : ['#CBD5E1'],
              borderRadius: 4,
              maxBarThickness: 24,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (ctx) => fmt(ctx.parsed.x),
              },
            },
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: '#E2E8F0' },
              ticks: { callback: (v) => formatCompactINR(v) },
            },
            y: { grid: { display: false } },
          },
        },
      });
    }
  }

  function csvSafeCell(value) {
    let str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
    // Neutralize spreadsheet formula injection characters (=, +, -, @)
    if (/^[=+\-@]/.test(str)) {
      str = "'" + str;
    }
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function exportCSV(filename, headers, rows) {
    const lines = [headers.map(csvSafeCell).join(',')];
    rows.forEach((row) => {
      lines.push(row.map(csvSafeCell).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Auto-mount on XAMPP PHP page
  document.addEventListener('DOMContentLoaded', () => {
    const dataEl = document.getElementById('vfReportChartData');
    if (dataEl) {
      try {
        mount(JSON.parse(dataEl.textContent || '{}'));
      } catch (_) {
        // Ignore malformed payload
      }
    }

    const csvBtn = document.getElementById('vfExportPerfCsv');
    const table = document.getElementById('vfProductPerfTable');
    if (csvBtn && table) {
      csvBtn.addEventListener('click', () => {
        const headers = ['Product', 'Category', 'Units Sold', 'Net Revenue', 'COGS', 'Est. Profit', 'Margin', 'In Stock'];
        const rows = [];
        table.querySelectorAll('tbody tr').forEach((tr) => {
          const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.replace(/\s+/g, ' ').trim());
          if (cells.length === headers.length) rows.push(cells);
        });
        exportCSV('storetrack-product-performance.csv', headers, rows);
      });
    }
  });

  window.VastraFlowReports = { mount, destroy, exportCSV };
})(window, document);
