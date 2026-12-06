/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: assets/js/dashboard.js
 * Module 2: Chart.js Visualizations for Executive Dashboard
 * ============================================================================
 *
 * Renders two clean, commercial SaaS charts:
 *   1. Sales Revenue Trend (Line + subtle teal area fill, 7/14/30-day switcher)
 *   2. Revenue by Clothing Category (Horizontal bar chart for high legibility)
 *
 * Shared between modules/dashboard/index.php (XAMPP) and the interactive
 * HTML preview (assets/js/preview-shell.js).
 */

(function (window, document) {
  'use strict';

  let salesTrendChart = null;
  let categoryChart = null;

  function formatCompactINR(value) {
    const num = Number(value) || 0;
    if (num >= 100000) return '₹' + (num / 100000).toFixed(1) + 'L';
    if (num >= 1000) return '₹' + (num / 1000).toFixed(1) + 'k';
    return '₹' + num.toFixed(0);
  }

  function destroyCharts() {
    if (salesTrendChart) {
      salesTrendChart.destroy();
      salesTrendChart = null;
    }
    if (categoryChart) {
      categoryChart.destroy();
      categoryChart = null;
    }
  }

  function renderSalesTrend(canvas, trend30, daysCount) {
    if (!canvas || typeof window.Chart === 'undefined') return;
    const slice = trend30.slice(-daysCount);

    if (salesTrendChart) {
      salesTrendChart.destroy();
      salesTrendChart = null;
    }

    salesTrendChart = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: slice.map((d) => d.label),
        datasets: [
          {
            label: 'Daily Revenue (₹)',
            data: slice.map((d) => d.revenue),
            backgroundColor: '#0D9488',
            hoverBackgroundColor: '#0F766E',
            borderRadius: 4,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
            callbacks: {
              label(ctx) {
                const point = slice[ctx.dataIndex];
                const rev = window.VastraFlow
                  ? window.VastraFlow.formatINR(ctx.parsed.y)
                  : '₹' + Number(ctx.parsed.y).toFixed(2);
                const orders = point ? point.orders : 0;
                return `${rev} (${orders} ${orders === 1 ? 'order' : 'orders'})`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: '#64748B',
              font: { family: "'DM Sans', sans-serif", size: 11 },
            },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: {
              color: '#64748B',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback(value) {
                return formatCompactINR(value);
              },
            },
          },
        },
      },
    });
  }

  function renderCategoryBreakdown(canvas, categories) {
    if (!canvas || typeof window.Chart === 'undefined') return;

    if (categoryChart) {
      categoryChart.destroy();
      categoryChart = null;
    }

    const sorted = [...categories].sort((a, b) => b.revenue - a.revenue);
    const hasCats = sorted.length > 0;

    categoryChart = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: hasCats ? sorted.map((c) => c.name) : ['No Categories'],
        datasets: [
          {
            label: 'Revenue (₹)',
            data: hasCats ? sorted.map((c) => c.revenue) : [0],
            backgroundColor: hasCats ? '#0F172A' : '#CBD5E1',
            hoverBackgroundColor: '#0D9488',
            borderRadius: 4,
            barThickness: 18,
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
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 6,
            callbacks: {
              label(ctx) {
                const cat = sorted[ctx.dataIndex];
                const rev = window.VastraFlow
                  ? window.VastraFlow.formatINR(ctx.parsed.x)
                  : '₹' + Number(ctx.parsed.x).toFixed(2);
                const units = cat ? cat.units : 0;
                return `${rev} · ${units} pcs sold`;
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: {
              color: '#64748B',
              font: { family: "'JetBrains Mono', monospace", size: 11 },
              callback(value) {
                return formatCompactINR(value);
              },
            },
          },
          y: {
            grid: { display: false },
            ticks: {
              color: '#334155',
              font: { family: "'DM Sans', sans-serif", size: 12 },
            },
          },
        },
      },
    });
  }

  function mount(payload, initialRange = 14) {
    if (!payload) return;
    const trendCanvas = document.getElementById('vfSalesTrendChart');
    const catCanvas = document.getElementById('vfCategoryChart');

    renderSalesTrend(trendCanvas, payload.trend30 || [], initialRange);
    renderCategoryBreakdown(catCanvas, payload.categories || []);

    document.querySelectorAll('[data-dashboard-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.getAttribute('data-dashboard-range')) || 14;
        document.querySelectorAll('[data-dashboard-range]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        renderSalesTrend(trendCanvas, payload.trend30 || [], days);
      });
    });
  }

  // Auto-initialize when loaded on modules/dashboard/index.php in XAMPP
  document.addEventListener('DOMContentLoaded', () => {
    const dataEl = document.getElementById('vfDashboardChartData');
    if (dataEl && dataEl.textContent) {
      try {
        const parsed = JSON.parse(dataEl.textContent);
        mount(parsed, 14);
      } catch (err) {
        console.error('[VastraFlow Dashboard] Invalid chart JSON payload:', err);
      }
    }
  });

  window.VastraFlowDashboard = {
    mount,
    destroy: destroyCharts,
  };
})(window, document);
