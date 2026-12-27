// =====================================================
// TREN HOTSPOT HISTORIS - PER PBPH
// Sumber: data/hotspot-harian/rekap-hotspot-harian.json
// Menggunakan rekap_pbph yang sudah tersimpan oleh aplikasi.
// =====================================================
(function () {
  'use strict';

  const DATA_URL = 'data/hotspot-harian/rekap-hotspot-harian.json';
  let allData = [];
  let chartInstances = [];
  let initializedPanel = null;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
  const fmt = v => Number(v || 0).toLocaleString('id-ID');

  function injectStyle() {
    if (document.getElementById('trenPbphStyle')) return;
    const style = document.createElement('style');
    style.id = 'trenPbphStyle';
    style.textContent = `
      .tren-pbph-panel{margin-top:28px;padding-top:24px;border-top:1px solid rgba(0,0,0,.12)}
      .tren-pbph-panel__header{margin-bottom:18px}
      .tren-pbph-panel__eyebrow,.pbph-trend-card__eyebrow{font-size:11px;font-weight:800;letter-spacing:.16em;color:#49633d}
      .tren-pbph-panel h3{margin:6px 0;font-size:24px}
      .tren-pbph-panel p{margin:0;color:#667085}
      .tren-pbph-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(390px,1fr));gap:18px}
      .pbph-trend-card{background:#fff;border:1px solid #d9dfd5;border-radius:14px;padding:18px;box-shadow:0 4px 16px rgba(20,40,20,.06)}
      .pbph-trend-card__header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:10px}
      .pbph-trend-card h4{margin:5px 0 0;font-size:16px;line-height:1.35}
      .pbph-trend-card__total{white-space:nowrap;background:#edf5ea;color:#2e5b2e;border-radius:999px;padding:7px 10px;font-size:12px;font-weight:700}
      .pbph-trend-card__chart{height:250px}
      .tren-pbph-empty{padding:24px;text-align:center;color:#667085;background:#f7f8f6;border:1px dashed #cfd7cc;border-radius:12px}
      @media(max-width:700px){.tren-pbph-grid{grid-template-columns:1fr}.pbph-trend-card__header{flex-direction:column}.pbph-trend-card__chart{height:220px}}
    `;
    document.head.appendChild(style);
  }

  async function loadStoredData() {
    const response = await fetch(DATA_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error('Data hotspot PBPH tidak dapat dibaca');
    const data = await response.json();
    allData = Array.isArray(data) ? data : [];
    return allData;
  }

  function getFilteredData() {
    if (typeof window.getHotspotTrendViewData === 'function') {
      return window.getHotspotTrendViewData().data || [];
    }

    const start = document.getElementById('tanggalMulaiTren')?.value || '';
    const end = document.getElementById('tanggalSelesaiTren')?.value || '';
    return allData.filter(item => (!start || item.tanggal >= start) && (!end || item.tanggal <= end));
  }

  function destroyCharts() {
    chartInstances.forEach(chart => {
      try { chart.destroy(); } catch (_) {}
    });
    chartInstances = [];
  }

  // Plugin label nilai puncak pada grafik PBPH.
  // Angka ditampilkan langsung pada puncak tanpa hover.
  const pbphPeakLabelsPlugin = {
    id: 'pbphPeakLabels',
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      chart.data.datasets.forEach((dataset, datasetIndex) => {
        const meta = chart.getDatasetMeta(datasetIndex);
        if (!meta || meta.hidden) return;

        const values = dataset.data || [];
        const points = meta.data || [];

        points.forEach((point, index) => {
          const value = Number(values[index] || 0);
          if (!Number.isFinite(value) || value <= 0) return;

          const previous = index > 0 ? Number(values[index - 1] || 0) : -Infinity;
          const next = index < values.length - 1 ? Number(values[index + 1] || 0) : -Infinity;

          const isPeak =
            (value >= previous && value >= next) &&
            (value > previous || value > next);

          const isEndpoint = index === 0 || index === values.length - 1;
          if (!isPeak && !isEndpoint) return;

          const text = value.toLocaleString('id-ID');
          ctx.save();
          ctx.font = '700 11px Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';

          const metrics = ctx.measureText(text);
          const padX = 4;
          const boxWidth = metrics.width + padX * 2;
          const boxHeight = 16;
          const x = point.x;
          const y = point.y;

          ctx.fillStyle = 'rgba(255,255,255,.92)';
          ctx.fillRect(x - boxWidth / 2, y - boxHeight - 4, boxWidth, boxHeight);
          ctx.fillStyle = dataset.borderColor || '#2e7d32';
          ctx.fillText(text, x, y - 7);
          ctx.restore();
        });
      });
    }
  };

  function render(data) {
    injectStyle();
    const container = document.getElementById('trenPbphCharts');
    if (!container) return;

    destroyCharts();
    container.innerHTML = '';

    const totals = {};
    data.forEach(day => {
      const rekap = day && typeof day.rekap_pbph === 'object' && day.rekap_pbph ? day.rekap_pbph : {};
      Object.entries(rekap).forEach(([name, count]) => {
        totals[name] = (totals[name] || 0) + Number(count || 0);
      });
    });

    const names = Object.entries(totals)
      .filter(([, total]) => total > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name);

    if (!names.length) {
      container.innerHTML = '<div class="tren-pbph-empty">Tidak ada rekap PBPH pada periode yang dipilih.</div>';
      return;
    }

    const labels = data.map(item => {
      const d = new Date(item.tanggal + 'T00:00:00');
      const isMonthly = item.tanggal.length === 10 && item.tanggal.endsWith('-01') &&
        data.length > 31;
      return d.toLocaleDateString('id-ID',
        isMonthly
          ? { month:'short', year:'numeric' }
          : { day:'2-digit', month:'short', year:'numeric' }
      );
    });

    names.forEach((name, index) => {
      const id = 'pbphTrendCanvas' + index;
      const card = document.createElement('div');
      card.className = 'pbph-trend-card';
      card.innerHTML = `
        <div class="pbph-trend-card__header">
          <div>
            <div class="pbph-trend-card__eyebrow">TREN HOTSPOT PER PBPH</div>
            <h4>${esc(name)}</h4>
          </div>
          <span class="pbph-trend-card__total">${fmt(totals[name])} hotspot</span>
        </div>
        <div class="pbph-trend-card__chart"><canvas id="${id}"></canvas></div>`;
      container.appendChild(card);

      const values = data.map(day => {
        const rekap = day && typeof day.rekap_pbph === 'object' && day.rekap_pbph ? day.rekap_pbph : {};
        return Number(rekap[name] || 0);
      });

      const chart = new Chart(document.getElementById(id), {
        type:'line',
        data:{
          labels,
          datasets:[{
            label:'Hotspot',
            data:values,
            borderColor:'#2e7d32',
            backgroundColor:'rgba(46,125,50,.12)',
            borderWidth:2.5,
            tension:.25,
            pointRadius:3,
            pointHoverRadius:5,
            fill:true
          }]
        },
        plugins:[pbphPeakLabelsPlugin],
        options:{
          responsive:true,
          maintainAspectRatio:false,
          interaction:{mode:'index',intersect:false},
          plugins:{
            legend:{display:false},
            tooltip:{callbacks:{label:ctx=>'Hotspot: '+fmt(ctx.raw)}}
          },
          scales:{
            y:{beginAtZero:true,ticks:{precision:0}},
            x:{ticks:{maxRotation:0,autoSkip:true,maxTicksLimit:10}}
          }
        }
      });
      chartInstances.push(chart);
    });
  }

  function ensurePanel() {
    const panel = document.getElementById('panel-tren-hotspot');
    if (!panel) return false;
    if (panel === initializedPanel && document.getElementById('trenPbphPanel')) return false;

    initializedPanel = panel;
    injectStyle();

    const old = document.getElementById('trenPbphPanel');
    if (old) old.remove();

    const wrapper = document.createElement('section');
    wrapper.id = 'trenPbphPanel';
    wrapper.className = 'tren-pbph-panel';
    wrapper.innerHTML = `
      <div class="tren-pbph-panel__header">
        <div class="tren-pbph-panel__eyebrow">ANALISIS PER PBPH</div>
        <h3>Tren Hotspot Setiap PBPH</h3>
        <p>Data diambil langsung dari rekap PBPH yang sudah tersimpan pada data hotspot harian.</p>
      </div>
      <div id="trenPbphCharts" class="tren-pbph-grid">
        <div class="tren-pbph-empty">Memuat rekap PBPH...</div>
      </div>`;

    const chartContainer = document.getElementById('container-grafik-hotspot');
    if (chartContainer && chartContainer.parentNode === panel) {
      chartContainer.insertAdjacentElement('afterend', wrapper);
    } else {
      panel.appendChild(wrapper);
    }

    const button = document.getElementById('btnTampilkanTren');
    if (button && !button.dataset.pbphBound) {
      button.dataset.pbphBound = '1';
      button.addEventListener('click', () => setTimeout(() => render(getFilteredData()), 50));
    }

    loadStoredData()
      .then(() => render(getFilteredData()))
      .catch(error => {
        const container = document.getElementById('trenPbphCharts');
        if (container) container.innerHTML = '<div class="tren-pbph-empty">Gagal membaca data rekap PBPH yang sudah tersimpan.</div>';
        console.error(error);
      });

    return true;
  }

  // Pantau perubahan DOM secara event-driven; hindari polling setiap 500 ms.
  ensurePanel();
  if (document.body && typeof MutationObserver !== 'undefined') {
    const panelObserver = new MutationObserver(() => ensurePanel());
    panelObserver.observe(document.body, { childList: true, subtree: true });
  }
  window.refreshTrenHotspotPBPH = async function () {
    await loadStoredData();
    render(getFilteredData());
  };
})();