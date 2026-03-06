/* ================================================================
   Copenhagen Weather Dashboard – Frontend Logic
   ================================================================ */

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const C = {
  primary:    '#2563eb',
  primaryLt:  'rgba(37,99,235,.10)',
  red:        '#ef4444',
  redLt:      'rgba(239,68,68,.10)',
  blue:       '#0ea5e9',
  blueLt:     'rgba(14,165,233,.10)',
  amber:      '#f59e0b',
  amberLt:    'rgba(245,158,11,.10)',
  green:      '#10b981',
  greenLt:    'rgba(16,185,129,.10)',
  purple:     '#8b5cf6',
  slate:      '#64748b',
  cyan:       '#06b6d4',
};

// Chart instance store (so we can destroy before re-creating)
const charts = {};

/* ── Chart.js global defaults ─────────────────────────────────── */
Chart.defaults.font.family   = "'Inter', sans-serif";
Chart.defaults.font.size     = 12;
Chart.defaults.color          = '#64748b';
Chart.defaults.plugins.legend.labels.usePointStyle = true;
Chart.defaults.plugins.legend.labels.padding       = 16;
Chart.defaults.plugins.tooltip.backgroundColor     = 'rgba(15,23,42,.88)';
Chart.defaults.plugins.tooltip.titleFont           = { weight: '600', size: 13 };
Chart.defaults.plugins.tooltip.bodyFont            = { size: 12 };
Chart.defaults.plugins.tooltip.padding             = 12;
Chart.defaults.plugins.tooltip.cornerRadius        = 8;
Chart.defaults.plugins.tooltip.boxPadding          = 4;

/* ── Initialisation ───────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  setupNavigation();
  showLoading();
  try {
    const data = await fetch('data/overview.json').then(r => {
      if (!r.ok) throw new Error('Failed to load data');
      return r.json();
    });
    hideLoading();
    renderStats(data.stats);
    buildYearlyTempChart(data.yearly);
    buildMonthlyTempChart(data.monthly_avg);
    buildHeatmap(data.heatmap);
    buildYearlyPrecipChart(data.yearly);
    buildMonthlyPrecipChart(data.monthly_avg);
    buildWeatherTypeChart(data.weather_types);
    buildSeasonalChart(data.seasonal);
    buildWindChart(data.monthly_avg);
    setupExplorer(data.available_years);
    observeFadeIn();
  } catch (err) {
    hideLoading();
    document.querySelector('main').innerHTML =
      `<div style="text-align:center;padding:4rem 1rem">
         <h2>Unable to load weather data</h2>
         <p style="color:#64748b;margin-top:.5rem">${err.message}</p>
         <button onclick="location.reload()" style="margin-top:1rem;padding:.6rem 1.5rem;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:600;cursor:pointer">Retry</button>
       </div>`;
  }
});

/* ── Loading helpers ──────────────────────────────────────────── */
function showLoading() { document.getElementById('loading').classList.remove('hidden'); }
function hideLoading() { document.getElementById('loading').classList.add('hidden'); }

/* ── Navigation ───────────────────────────────────────────────── */
function setupNavigation() {
  const links = document.querySelectorAll('.nav-link');
  const navbar = document.getElementById('navbar');

  // Smooth scroll
  links.forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const target = document.querySelector(link.getAttribute('href'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Scroll-spy
  const sections = document.querySelectorAll('.section');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        links.forEach(l => l.classList.remove('active'));
        const active = document.querySelector(`.nav-link[href="#${entry.target.id}"]`);
        if (active) active.classList.add('active');
      }
    });
  }, { threshold: 0.25, rootMargin: '-64px 0px -40% 0px' });
  sections.forEach(s => observer.observe(s));

  // Navbar shadow
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 40);
  }, { passive: true });
}

/* ── Fade-in on scroll ────────────────────────────────────────── */
function observeFadeIn() {
  document.querySelectorAll('.chart-card, .stat-card').forEach(el => el.classList.add('fade-in'));
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } });
  }, { threshold: 0.15 });
  document.querySelectorAll('.fade-in').forEach(el => io.observe(el));
}

/* ── Render stats cards ───────────────────────────────────────── */
function renderStats(s) {
  animateValue('sv-avg-temp',  s.avg_temp,  '°C');
  animateValue('sv-rec-high',  s.record_high.value, '°C');
  animateValue('sv-rec-low',   s.record_low.value,  '°C');
  animateValue('sv-precip',    s.avg_yearly_precip, ' mm');
  animateValue('sv-wind',      s.avg_wind,  ' km/h');
  animateValue('sv-rainy',     s.rainy_days_pct, '%');

  document.getElementById('sd-rec-high').textContent = s.record_high.date;
  document.getElementById('sd-rec-low').textContent  = s.record_low.date;
}

function animateValue(id, target, suffix) {
  const el = document.getElementById(id);
  if (!el) return;
  const duration = 1200;
  const start = performance.now();
  const isFloat = String(target).includes('.') || Math.abs(target) < 100;

  function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const val = (target * ease);
    el.textContent = (isFloat ? val.toFixed(1) : Math.round(val)) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ── Helper: make / remake a chart ────────────────────────────── */
function makeChart(key, ctx, config) {
  if (charts[key]) charts[key].destroy();
  charts[key] = new Chart(ctx, config);
  return charts[key];
}

/* ================================================================
   CHARTS
   ================================================================ */

/* ── 1. Yearly Temperature Trend ──────────────────────────────── */
function buildYearlyTempChart(y) {
  const ctx = document.getElementById('chartYearlyTemp');
  makeChart('yearlyTemp', ctx, {
    type: 'line',
    data: {
      labels: y.years,
      datasets: [
        {
          label: 'Record High',
          data: y.max_temp,
          borderColor: C.red,
          backgroundColor: C.redLt,
          borderWidth: 2,
          borderDash: [6, 3],
          pointRadius: 4,
          pointBackgroundColor: C.red,
          tension: .3,
          fill: false,
        },
        {
          label: 'Annual Mean',
          data: y.avg_temp,
          borderColor: C.amber,
          backgroundColor: C.amberLt,
          borderWidth: 3,
          pointRadius: 5,
          pointBackgroundColor: C.amber,
          tension: .3,
          fill: false,
        },
        {
          label: 'Record Low',
          data: y.min_temp,
          borderColor: C.blue,
          backgroundColor: C.blueLt,
          borderWidth: 2,
          borderDash: [6, 3],
          pointRadius: 4,
          pointBackgroundColor: C.blue,
          tension: .3,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.dataset.label}: ${item.parsed.y}°C` },
        },
      },
      scales: {
        y: {
          title: { display: true, text: '°C' },
          grid: { color: 'rgba(0,0,0,.04)' },
        },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ── 2. Monthly Temperature Pattern ───────────────────────────── */
function buildMonthlyTempChart(m) {
  const ctx = document.getElementById('chartMonthlyTemp');
  makeChart('monthlyTemp', ctx, {
    type: 'line',
    data: {
      labels: m.months,
      datasets: [
        {
          label: 'Avg High',
          data: m.avg_max,
          borderColor: C.red,
          backgroundColor: 'rgba(239,68,68,.06)',
          borderWidth: 2,
          pointRadius: 4,
          pointBackgroundColor: C.red,
          tension: .35,
          fill: '+2',
        },
        {
          label: 'Mean',
          data: m.avg_temp,
          borderColor: C.amber,
          borderWidth: 3,
          pointRadius: 5,
          pointBackgroundColor: C.amber,
          tension: .35,
          fill: false,
        },
        {
          label: 'Avg Low',
          data: m.avg_min,
          borderColor: C.blue,
          borderWidth: 2,
          pointRadius: 4,
          pointBackgroundColor: C.blue,
          tension: .35,
          fill: false,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.dataset.label}: ${item.parsed.y}°C` },
        },
      },
      scales: {
        y: { title: { display: true, text: '°C' }, grid: { color: 'rgba(0,0,0,.04)' } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ── 3. Temperature Heatmap (HTML/CSS grid) ───────────────────── */
function buildHeatmap(data) {
  const container = document.getElementById('heatmap');
  const temps = data.map(d => d.temp);
  const minT = Math.min(...temps);
  const maxT = Math.max(...temps);
  const years = [...new Set(data.map(d => d.year))].sort();

  let html = '<div class="heatmap-grid">';
  // Header row
  html += '<div class="heatmap-label"></div>';
  MONTHS.forEach(m => { html += `<div class="heatmap-header">${m}</div>`; });

  years.forEach(year => {
    html += `<div class="heatmap-label">${year}</div>`;
    for (let mo = 1; mo <= 12; mo++) {
      const entry = data.find(d => d.year === year && d.month === mo);
      if (entry) {
        const color = tempColor(entry.temp, minT, maxT);
        html += `<div class="heatmap-cell" style="background:${color}" title="${MONTHS[mo-1]} ${year}: ${entry.temp}°C">${entry.temp}</div>`;
      } else {
        html += '<div class="heatmap-cell" style="background:#e2e8f0">–</div>';
      }
    }
  });
  html += '</div>';
  container.innerHTML = html;
}

function tempColor(temp, min, max) {
  const ratio = Math.max(0, Math.min(1, (temp - min) / (max - min)));
  const hue = (1 - ratio) * 240;           // 240 (blue) → 0 (red)
  const sat = 65 + ratio * 15;              // slightly more saturated for warm
  const light = 48 + (1 - Math.abs(ratio - .5) * 2) * 10; // brighter at extremes
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

/* ── 4. Yearly Precipitation ──────────────────────────────────── */
function buildYearlyPrecipChart(y) {
  const ctx = document.getElementById('chartYearlyPrecip');
  const avg = y.total_precip.reduce((a, b) => a + b, 0) / y.total_precip.length;

  makeChart('yearlyPrecip', ctx, {
    type: 'bar',
    data: {
      labels: y.years,
      datasets: [{
        label: 'Total Precipitation',
        data: y.total_precip,
        backgroundColor: y.total_precip.map(v => v >= avg ? C.primary : C.blueLt),
        borderColor: y.total_precip.map(v => v >= avg ? C.primary : C.blue),
        borderWidth: 1,
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.parsed.y.toFixed(0)} mm` },
        },
        annotation: undefined,
      },
      scales: {
        y: { beginAtZero: true, title: { display: true, text: 'mm' }, grid: { color: 'rgba(0,0,0,.04)' } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ── 5. Monthly Precipitation Pattern ─────────────────────────── */
function buildMonthlyPrecipChart(m) {
  const ctx = document.getElementById('chartMonthlyPrecip');
  makeChart('monthlyPrecip', ctx, {
    type: 'bar',
    data: {
      labels: m.months,
      datasets: [{
        label: 'Avg Monthly Precipitation',
        data: m.avg_precip,
        backgroundColor: 'rgba(37,99,235,.55)',
        borderColor: C.primary,
        borderWidth: 1,
        borderRadius: 6,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.parsed.y} mm` },
        },
      },
      scales: {
        y: { beginAtZero: true, title: { display: true, text: 'mm' }, grid: { color: 'rgba(0,0,0,.04)' } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ── 6. Weather Type Doughnut ─────────────────────────────────── */
function buildWeatherTypeChart(wt) {
  const ctx = document.getElementById('chartWeatherType');
  const palette = [C.amber, C.slate, C.blue, C.primary, '#e2e8f0', C.purple, C.cyan];

  makeChart('weatherType', ctx, {
    type: 'doughnut',
    data: {
      labels: wt.labels,
      datasets: [{
        data: wt.counts,
        backgroundColor: palette.slice(0, wt.labels.length),
        borderWidth: 2,
        borderColor: '#fff',
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '55%',
      plugins: {
        legend: { position: 'bottom', labels: { padding: 14, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: item => {
              const total = item.dataset.data.reduce((a, b) => a + b, 0);
              const pct = ((item.parsed / total) * 100).toFixed(1);
              return ` ${item.label}: ${item.parsed.toLocaleString()} days (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

/* ── 7. Seasonal Temperature ──────────────────────────────────── */
function buildSeasonalChart(s) {
  const ctx = document.getElementById('chartSeasonal');
  const seasonColors = ['#3b82f6', '#10b981', '#f59e0b', '#f97316'];

  makeChart('seasonal', ctx, {
    type: 'bar',
    data: {
      labels: s.seasons,
      datasets: [
        {
          label: 'Avg High',
          data: s.avg_max,
          backgroundColor: seasonColors.map(c => c + '99'),
          borderColor: seasonColors,
          borderWidth: 1,
          borderRadius: 4,
        },
        {
          label: 'Mean',
          data: s.avg_temp,
          backgroundColor: seasonColors.map(c => c + '55'),
          borderColor: seasonColors,
          borderWidth: 1,
          borderRadius: 4,
        },
        {
          label: 'Avg Low',
          data: s.avg_min,
          backgroundColor: seasonColors.map(c => c + '22'),
          borderColor: seasonColors,
          borderWidth: 1,
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.dataset.label}: ${item.parsed.y}°C` },
        },
      },
      scales: {
        y: { title: { display: true, text: '°C' }, grid: { color: 'rgba(0,0,0,.04)' } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ── 8. Monthly Wind Speed ────────────────────────────────────── */
function buildWindChart(m) {
  const ctx = document.getElementById('chartWind');
  makeChart('wind', ctx, {
    type: 'line',
    data: {
      labels: m.months,
      datasets: [{
        label: 'Avg Daily Max Wind',
        data: m.avg_wind,
        borderColor: C.green,
        backgroundColor: C.greenLt,
        borderWidth: 2.5,
        pointRadius: 4,
        pointBackgroundColor: C.green,
        tension: .35,
        fill: true,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: item => `${item.parsed.y} km/h` },
        },
      },
      scales: {
        y: { title: { display: true, text: 'km/h' }, grid: { color: 'rgba(0,0,0,.04)' } },
        x: { grid: { display: false } },
      },
    },
  });
}

/* ================================================================
   YEAR EXPLORER
   ================================================================ */

function setupExplorer(years) {
  const sel = document.getElementById('yearSelect');
  years.forEach(y => {
    const opt = document.createElement('option');
    opt.value = y; opt.textContent = y;
    sel.appendChild(opt);
  });
  sel.value = years[years.length - 1]; // default to latest year
  sel.addEventListener('change', () => loadYear(sel.value));
  loadYear(sel.value);
}

async function loadYear(year) {
  try {
    const data = await fetch(`data/daily_${year}.json`).then(r => r.json());
    if (data.error) throw new Error(data.error);

    // Summary stats
    const avgTemp = (data.temp_mean.reduce((a,b) => a+b, 0) / data.temp_mean.length).toFixed(1);
    const maxTemp = Math.max(...data.temp_max).toFixed(1);
    const minTemp = Math.min(...data.temp_min).toFixed(1);
    const totalPrecip = data.precipitation.reduce((a,b) => a+b, 0).toFixed(0);
    const rainyDays = data.precipitation.filter(v => v > 0.1).length;
    const avgWind = (data.wind_max.reduce((a,b) => a+b, 0) / data.wind_max.length).toFixed(1);

    document.getElementById('explorerStats').innerHTML = `
      <div class="explorer-stat"><div class="es-label">Avg Temp</div><div class="es-value">${avgTemp}°C</div></div>
      <div class="explorer-stat"><div class="es-label">Max Temp</div><div class="es-value">${maxTemp}°C</div></div>
      <div class="explorer-stat"><div class="es-label">Min Temp</div><div class="es-value">${minTemp}°C</div></div>
      <div class="explorer-stat"><div class="es-label">Precipitation</div><div class="es-value">${totalPrecip} mm</div></div>
      <div class="explorer-stat"><div class="es-label">Rainy Days</div><div class="es-value">${rainyDays}</div></div>
      <div class="explorer-stat"><div class="es-label">Avg Wind</div><div class="es-value">${avgWind} km/h</div></div>
    `;

    document.getElementById('explorerTempTitle').textContent  = `Daily Temperature – ${year}`;
    document.getElementById('explorerPrecipTitle').textContent = `Daily Precipitation – ${year}`;

    // Build date labels (show month names at the 1st of each month)
    const labels = data.dates.map(d => {
      const parts = d.split('-');
      return parts[2] === '01' ? MONTHS[parseInt(parts[1], 10) - 1] : '';
    });

    // Temperature chart
    const ctxT = document.getElementById('chartExplorerTemp');
    makeChart('explorerTemp', ctxT, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'High',
            data: data.temp_max,
            borderColor: 'rgba(239,68,68,.35)',
            backgroundColor: 'rgba(255,180,100,.10)',
            borderWidth: 1,
            pointRadius: 0,
            tension: .25,
            fill: '+2',
          },
          {
            label: 'Mean',
            data: data.temp_mean,
            borderColor: C.amber,
            borderWidth: 2,
            pointRadius: 0,
            tension: .25,
            fill: false,
          },
          {
            label: 'Low',
            data: data.temp_min,
            borderColor: 'rgba(14,165,233,.35)',
            borderWidth: 1,
            pointRadius: 0,
            tension: .25,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          tooltip: {
            callbacks: {
              title: items => data.dates[items[0].dataIndex],
              label: item => `${item.dataset.label}: ${item.parsed.y}°C`,
            },
          },
        },
        scales: {
          y: { title: { display: true, text: '°C' }, grid: { color: 'rgba(0,0,0,.04)' } },
          x: {
            grid: { display: false },
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
          },
        },
      },
    });

    // Precipitation chart
    const ctxP = document.getElementById('chartExplorerPrecip');
    makeChart('explorerPrecip', ctxP, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Precipitation',
          data: data.precipitation,
          backgroundColor: 'rgba(37,99,235,.5)',
          borderColor: C.primary,
          borderWidth: 0,
          borderRadius: 1,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          tooltip: {
            callbacks: {
              title: items => data.dates[items[0].dataIndex],
              label: item => `${item.parsed.y} mm`,
            },
          },
        },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'mm' }, grid: { color: 'rgba(0,0,0,.04)' } },
          x: {
            grid: { display: false },
            ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
          },
        },
      },
    });

  } catch (err) {
    console.error('Failed to load year data:', err);
    document.getElementById('explorerStats').innerHTML =
      `<p style="color:#ef4444">Failed to load data for ${year}.</p>`;
  }
}
