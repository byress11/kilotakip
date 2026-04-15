/* ── KİLO TAKİP – app.js ─────────────────────────────────────────── */

// ── LocalStorage ───────────────────────────────────────────────────────
function getEntries()      { return JSON.parse(localStorage.getItem('kt_entries')  || '[]'); }
function saveEntries(a)    { localStorage.setItem('kt_entries', JSON.stringify(a)); }
function getSettings()     { return JSON.parse(localStorage.getItem('kt_settings') || '{}'); }
function saveSettings(obj) { localStorage.setItem('kt_settings', JSON.stringify(obj)); }
function getWater()        {
  const d = JSON.parse(localStorage.getItem('kt_water') || '{}');
  return d[todayStr()] || 0;
}
function setWater(n)       {
  const d = JSON.parse(localStorage.getItem('kt_water') || '{}');
  d[todayStr()] = n;
  localStorage.setItem('kt_water', JSON.stringify(d));
}

// ── Helpers ────────────────────────────────────────────────────────────
function todayStr() { return new Date().toISOString().split('T')[0]; }
function dayOfYear(str) {
  const d = new Date(str + 'T12:00:00');
  const s = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d - s) / 86400000);
}
function formatDate(str) {
  if (!str) return '';
  return new Date(str + 'T12:00:00').toLocaleDateString('tr-TR', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}
function formatDateShort(str) {
  if (!str) return '';
  return new Date(str + 'T12:00:00').toLocaleDateString('tr-TR', {
    day: '2-digit', month: 'short'
  });
}
function daysBetween(a, b) {
  return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
}
function addDays(str, n) {
  const d = new Date(str + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().split('T')[0];
}

// ── BMI ────────────────────────────────────────────────────────────────
function calcBMI(kg, cm) {
  if (!kg || !cm || cm < 50) return null;
  return +((kg / ((cm / 100) ** 2)).toFixed(1));
}
function bmiInfo(bmi) {
  if (!bmi) return { label: '—', cls: '' };
  if (bmi < 18.5) return { label: 'Zayıf',       cls: 'bmi-zayif' };
  if (bmi < 25)   return { label: 'Normal',       cls: 'bmi-normal' };
  if (bmi < 30)   return { label: 'Fazla Kilolu', cls: 'bmi-fazla' };
  return              { label: 'Obez',        cls: 'bmi-obez' };
}
function bmiPct(bmi) { return Math.max(2, Math.min(98, ((bmi - 15) / 25) * 100)); }

// ── Streak ─────────────────────────────────────────────────────────────
function calcStreak() {
  const entries = getEntries().map(e => e.tarih).sort();
  if (!entries.length) return 0;
  let streak = 0;
  let cur = todayStr();
  while (true) {
    if (entries.includes(cur)) {
      streak++;
      cur = addDays(cur, -1);
    } else if (cur !== todayStr() && entries.includes(addDays(cur, 1))) {
      cur = addDays(cur, -1);
    } else {
      break;
    }
  }
  return streak;
}

// ── Consistency last 30 days ────────────────────────────────────────────
function getConsistency30() {
  const entries = new Set(getEntries().map(e => e.tarih));
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = addDays(todayStr(), -i);
    days.push({ date: d, logged: entries.has(d), isToday: d === todayStr() });
  }
  return days;
}

// ── Moving average ─────────────────────────────────────────────────────
function movingAvg(data, n = 5) {
  return data.map((_, i) => {
    const slice = data.slice(Math.max(0, i - n + 1), i + 1);
    return +(slice.reduce((s, v) => s + v, 0) / slice.length).toFixed(2);
  });
}

// ── Trend prediction ───────────────────────────────────────────────────
function predictGoalDate(entries, hedef) {
  if (!hedef || entries.length < 3) return null;
  const sorted = [...entries].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const last5  = sorted.slice(-5);
  if (last5.length < 2) return null;
  const days   = daysBetween(last5[0].tarih, last5[last5.length - 1].tarih);
  if (days === 0) return null;
  const kgPerDay = (last5[last5.length - 1].kilo - last5[0].kilo) / days;
  if (kgPerDay === 0) return null;
  const current  = sorted[sorted.length - 1].kilo;
  const diff     = hedef - current;
  if ((diff > 0 && kgPerDay < 0) || (diff < 0 && kgPerDay > 0)) return null; // wrong direction
  const daysNeeded = Math.round(diff / kgPerDay);
  if (daysNeeded < 0 || daysNeeded > 3650) return null;
  return addDays(todayStr(), daysNeeded);
}

// ── Toast ──────────────────────────────────────────────────────────────
function toast(msg, type = 'success') {
  const box = document.getElementById('toastBox');
  const el  = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// ── Tab ────────────────────────────────────────────────────────────────
function switchTab(id) {
  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.bnav-btn').forEach(b => b.classList.remove('active'));
  const sec = document.getElementById('tab-' + id);
  const btn = document.querySelector(`.bnav-btn[data-tab="${id}"]`);
  if (sec) sec.classList.add('active');
  if (btn) btn.classList.add('active');

  updatePageTitle(id);

  if (id === 'grafik')   renderChart();
  if (id === 'gecmis')   renderHistory();
  if (id === 'besinler') renderNutrition();
}

function updatePageTitle(id) {
  const titles = {
    dashboard: '',
    giris:     '',
    grafik:    'Kilo Grafiği',
    gecmis:    'Geçmiş',
    atistirma: 'Atıştırmalıklar',
    besinler:  'Besin Bilgileri'
  };
}

// ── Daily indices ──────────────────────────────────────────────────────
function dailyIdx(arr) { return dayOfYear(todayStr()) % arr.length; }

// ── Dashboard ──────────────────────────────────────────────────────────
function renderDashboard() {
  const entries  = getEntries().sort((a, b) => a.tarih.localeCompare(b.tarih));
  const settings = getSettings();
  const last     = entries[entries.length - 1];
  const prev     = entries[entries.length - 2];

  // Greeting
  const h = new Date().getHours();
  const gr = h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
  const ad = settings.ad || '';
  document.getElementById('dashGreeting').textContent = ad ? `${gr}, ${ad}! 👋` : `${gr}! 👋`;

  // Quote
  const q = MOTIVASYON_SOZLERI[dailyIdx(MOTIVASYON_SOZLERI)];
  document.getElementById('quoteText').textContent   = q.soz;
  document.getElementById('quoteAuthor').textContent = q.yazar;

  // Tip
  document.getElementById('tipText').textContent = GUNLUK_IPUCLARI[dailyIdx(GUNLUK_IPUCLARI)];

  // Streak
  const streak = calcStreak();
  const sEl = document.getElementById('streakBanner');
  document.getElementById('streakVal').textContent   = streak;
  document.getElementById('streakDesc').textContent  = streak > 0
    ? `Üst üste ${streak} gün kayıt — harika gidiyorsun! 🎉`
    : 'Bugün ilk kaydını yap, serini başlat!';
  sEl.className = 'streak-banner' + (streak === 0 ? ' streak-zero' : '');

  // Stat boxes
  document.getElementById('dashKilo').textContent = last ? last.kilo + ' kg' : '—';
  const diff = last && prev ? +(last.kilo - prev.kilo).toFixed(1) : null;
  const diffEl = document.getElementById('dashDiff');
  if (diff !== null) {
    diffEl.textContent = (diff > 0 ? '▲ +' : '▼ ') + Math.abs(diff) + ' kg';
    diffEl.className   = 'sb-sub ' + (diff < 0 ? 'sb-green' : diff > 0 ? 'sb-red' : 'sb-gray');
  } else {
    diffEl.textContent = last ? 'İlk kayıt' : 'Giriş yok';
    diffEl.className   = 'sb-sub sb-gray';
  }

  document.getElementById('dashHedef').textContent = settings.hedef ? settings.hedef + ' kg' : '—';
  const kalanEl = document.getElementById('dashKalan');
  if (last && settings.hedef) {
    const k = +(last.kilo - settings.hedef).toFixed(1);
    kalanEl.textContent = Math.abs(k) + ' kg ' + (k > 0 ? 'fazla' : k < 0 ? 'eksik' : '✓');
    kalanEl.className   = 'sb-sub ' + (k > 0 ? 'sb-red' : k < 0 ? 'sb-green' : 'sb-green');
  } else {
    kalanEl.textContent = 'Hedef yok';
    kalanEl.className   = 'sb-sub sb-gray';
  }

  document.getElementById('dashGiris').textContent = entries.length;
  document.getElementById('dashGirisSub').textContent = entries.length > 0
    ? 'Son: ' + formatDateShort(last.tarih)
    : 'Henüz yok';

  // BMI
  const bmi = last && settings.boy ? calcBMI(last.kilo, settings.boy) : null;
  const bi  = bmiInfo(bmi);
  document.getElementById('dashBmiVal').textContent  = bmi || '—';
  const catEl = document.getElementById('dashBmiCat');
  catEl.textContent = bi.label;
  catEl.className   = 'bmi-badge ' + bi.cls;
  if (bmi) document.getElementById('dashBmiNeedle').style.left = bmiPercent(bmi) + '%';

  // Goal ring
  renderGoalRing(last, settings, entries);

  // Consistency grid
  renderConsistencyGrid();

  // Snack preview (top 3 of day)
  renderSnackPreview();
}

function bmiPercent(bmi) { return Math.max(2, Math.min(98, ((bmi - 15) / 25) * 100)) + '%'; }

// ── Goal Ring ──────────────────────────────────────────────────────────
function renderGoalRing(last, settings, entries) {
  const wrap = document.getElementById('goalRingSection');
  if (!last || !settings.hedef || !settings.startKilo) {
    wrap.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);padding:12px 0">
      Hedef kilo ve başlangıç ağırlığını <strong>Giriş</strong> sekmesinden ayarlayın.
    </div>`;
    return;
  }

  const start  = parseFloat(settings.startKilo);
  const hedef  = parseFloat(settings.hedef);
  const cur    = last.kilo;
  const total  = Math.abs(hedef - start);
  const done   = Math.abs(cur - start);
  const pct    = total > 0 ? Math.min(100, Math.max(0, (done / total) * 100)) : 0;
  const r      = 42;
  const circ   = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  const pred = predictGoalDate(entries, hedef);
  const predText = pred
    ? `Bu gidişle hedefe yaklaşık <strong>${formatDate(pred)}</strong> tarihinde ulaşabilirsin! 🎯`
    : entries.length < 3 ? 'Tahmin için daha fazla giriş gerekli.' : 'Farklı bir yöne gidiyorsun — hedefi güncelle.';

  wrap.innerHTML = `
    <div class="goal-ring-wrap">
      <svg class="ring-svg" width="100" height="100" viewBox="0 0 100 100">
        <circle class="ring-track" cx="50" cy="50" r="${r}"/>
        <circle class="ring-fill" cx="50" cy="50" r="${r}"
          stroke-dasharray="${circ}"
          stroke-dashoffset="${offset}"/>
        <text class="ring-center" x="50" y="46">${Math.round(pct)}%</text>
        <text class="ring-center-sub" x="50" y="60">hedef</text>
      </svg>
      <div class="ring-details">
        <div class="rd-title">Hedefe İlerleme</div>
        <div class="rd-row"><span>Başlangıç</span><span>${start} kg</span></div>
        <div class="rd-row"><span>Güncel</span><span>${cur} kg</span></div>
        <div class="rd-row"><span>Hedef</span><span>${hedef} kg</span></div>
        <div class="rd-row"><span>Kalan</span><span>${Math.abs(+(cur - hedef).toFixed(1))} kg</span></div>
        <div class="rd-predict">${predText}</div>
      </div>
    </div>`;
}

// ── Consistency Grid ────────────────────────────────────────────────────
function renderConsistencyGrid() {
  const days = getConsistency30();
  const container = document.getElementById('consistGrid');
  container.innerHTML = days.map(d =>
    `<div class="cg-day${d.logged ? ' logged' : ''}${d.isToday ? ' today' : ''}" title="${formatDateShort(d.date)}"></div>`
  ).join('');
  const count = days.filter(d => d.logged).length;
  document.getElementById('consistLabel').textContent = `Son 30 günde ${count} gün kayıt yapıldı`;
}

// ── Snack Preview (dashboard) ───────────────────────────────────────────
function renderSnackPreview() {
  const today = dayOfYear(todayStr());
  const picks = [
    ATISTIRMALIK_ONERILERI[today % ATISTIRMALIK_ONERILERI.length],
    ATISTIRMALIK_ONERILERI[(today + 7)  % ATISTIRMALIK_ONERILERI.length],
    ATISTIRMALIK_ONERILERI[(today + 13) % ATISTIRMALIK_ONERILERI.length]
  ];
  document.getElementById('snackPreview').innerHTML = picks.map(s => `
    <div class="snack-row">
      <span class="snack-row-emoji">${s.emoji}</span>
      <div class="snack-row-info">
        <div class="snack-row-name">${s.ad}</div>
        <div class="snack-row-detail">${s.porsiyon}</div>
      </div>
      <span class="snack-row-cal">🔥 ${s.kalori}</span>
    </div>`).join('');
}

// ── FAB Modal ──────────────────────────────────────────────────────────
function openFAB() {
  const settings = getSettings();
  const entries  = getEntries();
  const last     = entries.sort((a,b) => a.tarih.localeCompare(b.tarih)).slice(-1)[0];
  document.getElementById('fabKilo').value = last ? last.kilo : '';
  document.getElementById('fabTarih').value = todayStr();
  document.getElementById('fabOverlay').classList.add('open');
  setTimeout(() => document.getElementById('fabKilo').focus(), 350);
}
function closeFAB() {
  document.getElementById('fabOverlay').classList.remove('open');
}
function stepKilo(delta) {
  const inp = document.getElementById('fabKilo');
  const val = parseFloat(inp.value) || 70;
  inp.value = Math.max(20, +(val + delta).toFixed(1));
}
function saveFAB(e) {
  e.preventDefault();
  const tarih = document.getElementById('fabTarih').value;
  const kilo  = parseFloat(document.getElementById('fabKilo').value);
  if (!tarih || isNaN(kilo) || kilo < 20 || kilo > 300) {
    toast('Geçerli bir kilo girin (20–300 kg)', 'error'); return;
  }
  const entries  = getEntries();
  const existing = entries.findIndex(e => e.tarih === tarih);
  if (existing >= 0) { entries[existing].kilo = kilo; toast('Güncellendi ✓'); }
  else               { entries.push({ tarih, kilo, not: '' }); toast('Kaydedildi ✓'); }
  saveEntries(entries);
  closeFAB();
  renderDashboard();
}

// ── Settings (Giriş Sekmesi) ────────────────────────────────────────────
function renderGirisSection() {
  const s = getSettings();
  document.getElementById('sAd').value    = s.ad    || '';
  document.getElementById('sBoy').value   = s.boy   || '';
  document.getElementById('sHedef').value = s.hedef || '';
  document.getElementById('sStart').value = s.startKilo || '';
  updateLiveBMI();
  renderWater();
  renderDetailEntryForm();
}

function saveSettingsForm() {
  const s = getSettings();
  s.ad        = document.getElementById('sAd').value.trim();
  s.boy       = document.getElementById('sBoy').value;
  s.hedef     = document.getElementById('sHedef').value;
  s.startKilo = document.getElementById('sStart').value;
  saveSettings(s);
  toast('Ayarlar kaydedildi ✓');
  renderDashboard();
  updateHeaderGreeting();
}

function updateHeaderGreeting() {
  const s = getSettings();
  const h = new Date().getHours();
  const gr = h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
  const el = document.getElementById('headerGreeting');
  if (el) el.innerHTML = s.ad
    ? `${gr}, <strong>${s.ad}</strong>`
    : gr;
}

function updateLiveBMI() {
  const kg = parseFloat(document.getElementById('sKiloLive') ? document.getElementById('sKiloLive').value : 0);
  const cm = parseFloat(document.getElementById('sBoy').value);
  const bmi  = calcBMI(kg, cm);
  const info = bmiInfo(bmi);
  const el = document.getElementById('liveBmiVal');
  const catEl = document.getElementById('liveBmiCat');
  const needleEl = document.getElementById('liveBmiNeedle');
  if (el) el.textContent = bmi || '—';
  if (catEl) { catEl.textContent = info.label; catEl.className = 'bmi-badge ' + info.cls; }
  if (needleEl && bmi) needleEl.style.left = bmiPercent(bmi);
}

function renderDetailEntryForm() {
  const entries = getEntries().sort((a,b) => a.tarih.localeCompare(b.tarih));
  const last    = entries[entries.length - 1];
  document.getElementById('detailTarih').value = todayStr();
  document.getElementById('detailKilo').value  = last ? last.kilo : '';
  document.getElementById('detailNot').value   = '';
}

function saveDetailEntry(e) {
  e.preventDefault();
  const tarih = document.getElementById('detailTarih').value;
  const kilo  = parseFloat(document.getElementById('detailKilo').value);
  const not   = document.getElementById('detailNot').value.trim();
  if (!tarih || isNaN(kilo) || kilo < 20 || kilo > 300) {
    toast('Geçerli bir kilo girin', 'error'); return;
  }
  const entries  = getEntries();
  const existing = entries.findIndex(e => e.tarih === tarih);
  if (existing >= 0) { entries[existing] = { tarih, kilo, not }; toast('Güncellendi ✓'); }
  else               { entries.push({ tarih, kilo, not }); toast('Kaydedildi ✓'); }
  saveEntries(entries);
  document.getElementById('detailKilo').value = '';
  document.getElementById('detailNot').value  = '';
  renderDashboard();
}

// ── Water ──────────────────────────────────────────────────────────────
function renderWater() {
  const n = getWater();
  document.getElementById('waterCount').textContent = n;
  document.querySelectorAll('.w-glass').forEach((btn, i) => {
    btn.classList.toggle('filled', i < n);
  });
  const pct = Math.min((n / 8) * 100, 100);
  document.getElementById('waterProg').style.width = pct + '%';
}
function tapGlass(i) {
  const cur = getWater();
  setWater(i + 1 === cur ? cur - 1 : i + 1);
  renderWater();
}

// ── Chart ──────────────────────────────────────────────────────────────
let weightChart = null;
let chartPeriod = '30';

function renderChart() {
  const ctx = document.getElementById('weightChart');
  if (!ctx) return;
  if (weightChart) { weightChart.destroy(); weightChart = null; }

  let entries = getEntries().sort((a, b) => a.tarih.localeCompare(b.tarih));
  if (chartPeriod !== 'all') {
    const cutoff = addDays(todayStr(), -parseInt(chartPeriod));
    entries = entries.filter(e => e.tarih >= cutoff);
  }

  const emptyEl = document.getElementById('chartEmpty');
  if (entries.length < 2) {
    if (emptyEl) emptyEl.style.display = 'flex';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';

  const labels  = entries.map(e => formatDateShort(e.tarih));
  const data    = entries.map(e => e.kilo);
  const mavg    = movingAvg(data, 5);
  const settings = getSettings();
  const avg     = +(data.reduce((s, v) => s + v, 0) / data.length).toFixed(1);

  const datasets = [
    {
      label: 'Kilo',
      data,
      borderColor: '#22c55e',
      backgroundColor: 'rgba(34,197,94,0.1)',
      fill: true,
      tension: 0.3,
      pointRadius: data.length > 30 ? 0 : 5,
      pointHoverRadius: 7,
      pointBackgroundColor: '#16a34a',
      pointBorderColor: '#fff',
      pointBorderWidth: 2,
      borderWidth: 2.5,
      order: 1
    },
    {
      label: 'Hareketli Ort.',
      data: mavg,
      borderColor: '#2563eb',
      borderDash: [5, 3],
      borderWidth: 2,
      pointRadius: 0,
      fill: false,
      tension: 0.4,
      order: 2
    }
  ];

  if (settings.hedef) {
    datasets.push({
      label: 'Hedef',
      data: data.map(() => parseFloat(settings.hedef)),
      borderColor: '#dc2626',
      borderDash: [8, 5],
      borderWidth: 1.5,
      pointRadius: 0,
      fill: false,
      order: 3
    });
  }

  weightChart = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: '#374151', font: { size: 11, weight: '600' }, padding: 16 }
        },
        tooltip: {
          backgroundColor: '#fff',
          borderColor: '#e5e7eb',
          borderWidth: 1,
          padding: 12,
          titleColor: '#111827',
          bodyColor: '#374151',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.raw} kg` }
        }
      },
      scales: {
        x: {
          grid:  { color: '#f3f4f6' },
          ticks: { color: '#9ca3af', maxTicksLimit: 8, font: { size: 11 } }
        },
        y: {
          grid:  { color: '#f3f4f6' },
          ticks: {
            color: '#9ca3af',
            font: { size: 11 },
            callback: v => v + ' kg'
          }
        }
      }
    }
  });
}

// ── History ────────────────────────────────────────────────────────────
function renderHistory() {
  const entries = getEntries().sort((a, b) => b.tarih.localeCompare(a.tarih));
  const tbody   = document.getElementById('historyBody');
  const sumEl   = document.getElementById('histSummary');

  if (entries.length > 0) {
    const kilos = entries.map(e => e.kilo);
    document.getElementById('histMin').textContent = Math.min(...kilos) + ' kg';
    document.getElementById('histMax').textContent = Math.max(...kilos) + ' kg';
    document.getElementById('histAvg').textContent = +(kilos.reduce((s,v)=>s+v,0)/kilos.length).toFixed(1) + ' kg';
    sumEl.style.display = 'grid';
  } else {
    sumEl.style.display = 'none';
  }

  if (!entries.length) {
    tbody.innerHTML = '<tr class="no-data"><td colspan="5">Henüz giriş yapılmadı.</td></tr>';
    return;
  }

  const sorted = getEntries().sort((a,b) => a.tarih.localeCompare(b.tarih));
  tbody.innerHTML = entries.map(entry => {
    const idx   = sorted.findIndex(e => e.tarih === entry.tarih);
    const prv   = sorted[idx - 1];
    let trendHtml = '<span class="trend-same">—</span>';
    if (prv) {
      const d = +(entry.kilo - prv.kilo).toFixed(1);
      if (d < 0)      trendHtml = `<span class="trend-down">▼ ${d} kg</span>`;
      else if (d > 0) trendHtml = `<span class="trend-up">▲ +${d} kg</span>`;
      else            trendHtml = `<span class="trend-same">= 0</span>`;
    }
    return `<tr>
      <td>${formatDate(entry.tarih)}</td>
      <td><strong>${entry.kilo} kg</strong></td>
      <td>${trendHtml}</td>
      <td style="font-size:0.8rem;color:var(--text-muted)">${entry.not || '—'}</td>
      <td><button class="btn btn-danger" onclick="deleteEntry('${entry.tarih}')">Sil</button></td>
    </tr>`;
  }).join('');
}

function deleteEntry(tarih) {
  if (!confirm(`${formatDate(tarih)} tarihli girişi silmek istediğinizden emin misiniz?`)) return;
  saveEntries(getEntries().filter(e => e.tarih !== tarih));
  renderHistory();
  renderDashboard();
  toast('Giriş silindi', 'info');
}

// ── Snacks ─────────────────────────────────────────────────────────────
let snackFilter = 'hepsi';
function renderSnacks(kat) {
  if (kat !== undefined) snackFilter = kat;
  const today   = dayOfYear(todayStr());
  const dailyI  = [today % ATISTIRMALIK_ONERILERI.length, (today+7)%ATISTIRMALIK_ONERILERI.length, (today+13)%ATISTIRMALIK_ONERILERI.length];
  let list = snackFilter === 'hepsi' ? ATISTIRMALIK_ONERILERI : ATISTIRMALIK_ONERILERI.filter(s => s.kategori === snackFilter);

  const tagMap = { protein:'tag-protein', meyve:'tag-meyve', tahil:'tag-tahil', içecek:'tag-icecek' };

  document.getElementById('snackGrid').innerHTML = list.map(s => {
    const origIdx = ATISTIRMALIK_ONERILERI.indexOf(s);
    const isDaily = dailyI.includes(origIdx);
    return `
    <div class="snack-card ${isDaily ? 'snack-daily-star' : ''}">
      <div class="snack-header">
        <span class="snack-emoji">${s.emoji}</span>
        <div><div class="snack-name">${s.ad}</div><div class="snack-portion">${s.porsiyon}</div></div>
      </div>
      <div class="snack-tags">
        <span class="tag ${tagMap[s.kategori]||''}">${s.kategori}</span>
        <span class="tag tag-kcal">🔥 ${s.kalori} kcal</span>
      </div>
      <div class="snack-benefit">${s.fayda}</div>
    </div>`;
  }).join('');
}

// ── Nutrition ──────────────────────────────────────────────────────────
function renderNutrition(q, kat) {
  q   = q   ?? document.getElementById('nutSearch').value;
  kat = kat ?? document.getElementById('nutKat').value;
  let list = BESIN_BILGILERI;
  if (q)   list = list.filter(b => b.ad.toLowerCase().includes(q.toLowerCase()));
  if (kat && kat !== 'hepsi') list = list.filter(b => b.kategori === kat);

  document.getElementById('nutBody').innerHTML = list.length === 0
    ? '<tr class="no-data"><td colspan="6">Sonuç bulunamadı.</td></tr>'
    : list.map(b => `
      <tr>
        <td><strong style="font-size:0.88rem">${b.ad}</strong></td>
        <td style="font-size:0.73rem;color:var(--text-muted)">${b.kategori}</td>
        <td class="nutri-kcal">${b.kalori}</td>
        <td class="nutri-protein">${b.protein}g</td>
        <td class="nutri-carb">${b.karbonhidrat}g</td>
        <td class="nutri-fat">${b.yag}g</td>
      </tr>`).join('');
}

function buildNutKat() {
  const cats = [...new Set(BESIN_BILGILERI.map(b => b.kategori))];
  const sel  = document.getElementById('nutKat');
  sel.innerHTML = '<option value="hepsi">Tüm Kategoriler</option>' +
    cats.map(c => `<option value="${c}">${c}</option>`).join('');
}

// ── Init ───────────────────────────────────────────────────────────────
function init() {
  // Bottom nav
  document.querySelectorAll('.bnav-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // FAB
  document.getElementById('fabBtn').addEventListener('click', openFAB);
  document.getElementById('fabOverlay').addEventListener('click', e => { if (e.target===e.currentTarget) closeFAB(); });
  document.getElementById('fabForm').addEventListener('submit', saveFAB);

  // Chart filters
  document.querySelectorAll('.filter-pill[data-period]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill[data-period]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      chartPeriod = btn.dataset.period;
      renderChart();
    });
  });

  // Snack filters
  document.querySelectorAll('.filter-pill[data-kat]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill[data-kat]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderSnacks(btn.dataset.kat);
    });
  });

  // Water glasses
  document.querySelectorAll('.w-glass').forEach((btn, i) => {
    btn.addEventListener('click', () => tapGlass(i));
  });

  // Settings form
  document.getElementById('settingsForm').addEventListener('submit', e => {
    e.preventDefault();
    saveSettingsForm();
  });

  // Detail entry
  document.getElementById('detailForm').addEventListener('submit', saveDetailEntry);

  // Nutrition
  buildNutKat();
  document.getElementById('nutSearch').addEventListener('input', () => renderNutrition());
  document.getElementById('nutKat').addEventListener('change', () => renderNutrition());

  // Init renders
  renderDashboard();
  renderGirisSection();
  renderSnacks();
  renderNutrition();
  updateHeaderGreeting();
  switchTab('dashboard');
}

document.addEventListener('DOMContentLoaded', init);
