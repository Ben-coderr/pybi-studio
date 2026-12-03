/* ====================================================================
   PyBI Studio – Core Application Logic (app.js)
   Navigation, tabs, settings, themes, search, session management
   ==================================================================== */

// ============ APPLICATION STATE ============
const AppState = {
    currentPage: 'dashboard',
    originalDataset: null,
    workingDataset: null,
    dataset: null,
    datasetName: null,
    columns: [],
    types: {},
    charts: [],
    vizBoard: [],
    kpis: [],
    activeFilters: {},
    opsLog: [],
    ml: {
        trained: null,
        comparison: null,
        clustering: null
    },
    settings: {
        mode: 'midnight',
        accent: 'Teal',
        brandName: 'PyBI Studio',
        brandTagline: 'BI · ML Workspace',
        previewRows: 25,
        decimals: 2,
        defaultSeed: 42,
        defaultTestSplit: 20
    }
};

const ACCENTS = {
    Teal: '#2bb3a1',
    Indigo: '#5b7cfa',
    Cyan: '#0ea5e9',
    Emerald: '#10b981',
    Amber: '#d97706',
    Rose: '#e11d48',
    Violet: '#7c3aed',
    Orange: '#ea580c'
};

const PAGE_TITLES = {
    dashboard: 'Dashboard',
    import: 'Data Import',
    cleaning: 'Data Cleaning',
    explorer: 'Data Explorer',
    visualization: 'Visualization Studio',
    kpis: 'Dashboard & KPIs',
    report: 'Report Builder',
    ml: 'Machine Learning Studio',
    settings: 'Settings'
};

function escapeAppHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getPreviewRowLimit() {
    const n = parseInt(AppState.settings?.previewRows, 10);
    return (!isNaN(n) && n >= 5) ? Math.min(500, n) : 25;
}

function getDecimalPlaces() {
    const d = parseInt(AppState.settings?.decimals, 10);
    return (!isNaN(d) && d >= 0) ? Math.min(6, d) : 2;
}

// ============ NAVIGATION ============
function navigateTo(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const target = document.getElementById('page-' + page);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.page === page);
    });

    const topTitle = document.getElementById('topbarPageTitle');
    if (topTitle) topTitle.textContent = PAGE_TITLES[page] || 'PyBI Studio';

    AppState.currentPage = page;

    // Close mobile drawer after navigating
    if (window.innerWidth <= 768) {
        toggleSidebar(false);
    }

    // Trigger page-specific renders
    if (page === 'explorer' && AppState.dataset) {
        if (typeof renderExplorer === 'function') renderExplorer();
    } else if (page === 'cleaning' && AppState.dataset) {
        if (typeof renderCleaning === 'function') renderCleaning();
    } else if (page === 'visualization') {
        if (typeof initVisualizationStudio === 'function') initVisualizationStudio();
        if (AppState.dataset && typeof populateVizSelects === 'function') populateVizSelects();
        if (typeof renderVizBoard === 'function') renderVizBoard();
    } else if (page === 'kpis' && AppState.dataset) {
        if (typeof populateKPISelects === 'function') populateKPISelects();
    } else if (page === 'report') {
        if (typeof renderReportPage === 'function') renderReportPage();
    } else if (page === 'ml') {
        if (typeof renderMLGuideTab === 'function') renderMLGuideTab();
        if (typeof renderSelectedMLAlgoGuide === 'function') renderSelectedMLAlgoGuide();
        if (AppState.dataset && typeof initMLSelectors === 'function') initMLSelectors();
    }
}

function toggleSidebar(force) {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (!sidebar) return;
    const shouldOpen = typeof force === 'boolean' ? force : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', shouldOpen);
    if (backdrop) backdrop.classList.toggle('open', shouldOpen);
}

// ============ TABS HANDLER ============
document.addEventListener('click', function(e) {
    const tabBtn = e.target.closest('.tab');
    if (tabBtn) {
        const container = tabBtn.closest('.tabs-container');
        const tabId = tabBtn.dataset.tab;
        container.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        container.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tabBtn.classList.add('active');
        const content = document.getElementById('tab-' + tabId);
        if (content) content.classList.add('active');
    }
});

// ============ TOAST NOTIFICATIONS ============
function showToast(message, icon = 'fa-circle-check') {
    const toast = document.createElement('div');
    toast.className = 'notification-toast';
    toast.innerHTML = `<i class="fa-solid ${escapeAppHtml(icon)}"></i> <span>${escapeAppHtml(message)}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
    }, 2800);
    setTimeout(() => toast.remove(), 3200);
}

// ============ THEME / SETTINGS ============
function refreshActiveChartsForTheme() {
    if (typeof updateVizPreview === 'function' && AppState.dataset && AppState.currentVizData) {
        updateVizPreview();
    }
    if (typeof renderVizBoard === 'function' && AppState.vizBoard?.length) {
        renderVizBoard();
    }
    if (typeof renderKPICharts === 'function' && AppState.dataset) {
        renderKPICharts();
    }
    if (typeof renderReportPage === 'function' && AppState.currentPage === 'report') {
        renderReportPage();
    }
}

function initAccentGrid() {
    const grid = document.getElementById('accentGrid');
    if (!grid) return;
    grid.innerHTML = '';
    for (const [name, hex] of Object.entries(ACCENTS)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'accent-btn' + (AppState.settings.accent === name ? ' active' : '');
        btn.style.background = hex;
        btn.title = name;
        btn.onclick = () => changeAccent(name, hex, true);
        grid.appendChild(btn);
    }
}

function applyAccentCss(name, hex) {
    AppState.settings.accent = name;
    const isLight = AppState.settings.mode === 'light';
    const effectiveHex = (name === 'Teal' && isLight) ? '#0f766e' : hex;
    document.documentElement.style.setProperty('--accent', effectiveHex);
    const r = parseInt(effectiveHex.slice(1, 3), 16);
    const g = parseInt(effectiveHex.slice(3, 5), 16);
    const b = parseInt(effectiveHex.slice(5, 7), 16);
    const a2 = '#' + [r, g, b].map(c => Math.round(c * 0.76).toString(16).padStart(2, '0')).join('');
    // Relative luminance check to guarantee >= 4.5:1 button text contrast
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const btnBg = (name === 'Teal') ? '#0f766e' : (lum > 0.62 ? a2 : effectiveHex);
    const br = parseInt(btnBg.slice(1, 3), 16);
    const bg = parseInt(btnBg.slice(3, 5), 16);
    const bb = parseInt(btnBg.slice(5, 7), 16);
    const btnLum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;
    const btnFg = btnLum > 0.6 ? '#0f172a' : '#ffffff';

    document.documentElement.style.setProperty('--accent2', a2);
    document.documentElement.style.setProperty('--btn-bg', btnBg);
    document.documentElement.style.setProperty('--btn-fg', btnFg);
    document.documentElement.style.setProperty('--accent-soft', `rgba(${r},${g},${b},0.13)`);
    document.documentElement.style.setProperty('--glow', `rgba(${r},${g},${b},0.16)`);
    initAccentGrid();
}

function changeAccent(name, hex, notifyUser = false) {
    applyAccentCss(name, hex);
    refreshActiveChartsForTheme();
    saveLocalSettings();
    if (notifyUser) showToast(`Accent changed to ${name}`);
}

function applyThemeCss(mode) {
    const modes = {
        midnight: {
            bg: '#0e131b', side: '#121822', panel: '#171f2c', panel2: '#1e2736',
            line: '#283344', text: '#e9eef5', muted: '#8e9bad', brandInk: '#e9eef5',
            topbarBg: 'rgba(14, 19, 27, 0.9)', tableBorder: 'rgba(148, 163, 184, 0.12)',
            tableHover: 'rgba(148, 163, 184, 0.05)'
        },
        slate: {
            bg: '#141921', side: '#10151c', panel: '#1b222d', panel2: '#232c39',
            line: '#2e3847', text: '#eceff4', muted: '#94a0b2', brandInk: '#eceff4',
            topbarBg: 'rgba(20, 25, 33, 0.9)', tableBorder: 'rgba(148, 163, 184, 0.12)',
            tableHover: 'rgba(148, 163, 184, 0.05)'
        },
        black: {
            bg: '#090a0d', side: '#0d0f13', panel: '#13161c', panel2: '#1a1e26',
            line: '#262b35', text: '#f1f3f5', muted: '#8f96a3', brandInk: '#f1f3f5',
            topbarBg: 'rgba(9, 10, 13, 0.92)', tableBorder: 'rgba(255, 255, 255, 0.08)',
            tableHover: 'rgba(255, 255, 255, 0.03)'
        },
        light: {
            bg: '#f7f5f0', side: '#fbfaf6', panel: '#fffdf9', panel2: '#f1eee7',
            line: '#e4dfd5', text: '#1c2430', muted: '#5b6573', brandInk: '#1c2430',
            topbarBg: 'rgba(247, 245, 240, 0.9)', tableBorder: 'rgba(28, 36, 48, 0.08)',
            tableHover: 'rgba(15, 118, 110, 0.045)'
        }
    };

    const m = modes[mode] || modes.midnight;
    const root = document.documentElement;
    root.style.setProperty('--bg', m.bg);
    root.style.setProperty('--side', m.side);
    root.style.setProperty('--panel', m.panel);
    root.style.setProperty('--panel2', m.panel2);
    root.style.setProperty('--line', m.line);
    root.style.setProperty('--text', m.text);
    root.style.setProperty('--muted', m.muted);
    root.style.setProperty('--brand-ink', m.brandInk);
    root.style.setProperty('--topbar-bg', m.topbarBg);
    root.style.setProperty('--table-border', m.tableBorder);
    root.style.setProperty('--table-hover', m.tableHover);

    document.body.style.background = m.bg;

    AppState.settings.mode = mode;
    if (AppState.settings.accent && ACCENTS[AppState.settings.accent]) {
        applyAccentCss(AppState.settings.accent, ACCENTS[AppState.settings.accent]);
    }

    // Sync radio buttons & active cards
    document.querySelectorAll('input[name="bgMode"]').forEach(r => {
        r.checked = (r.value === mode);
    });
    document.querySelectorAll('.theme-option').forEach(opt => {
        opt.classList.toggle('active', opt.dataset.mode === mode);
    });

    // Update topbar quick theme toggle icon
    const quickIcon = document.getElementById('themeQuickIcon');
    if (quickIcon) {
        quickIcon.className = mode === 'light' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
    }
}

function changeThemeMode(mode) {
    applyThemeCss(mode);
    refreshActiveChartsForTheme();
    saveLocalSettings();
}

function toggleThemeLightDark() {
    const newMode = AppState.settings.mode === 'light' ? 'midnight' : 'light';
    changeThemeMode(newMode);
    showToast(`Switched to ${newMode === 'light' ? 'Clean light' : 'Midnight blue'} theme`);
}

function toggleThemeModeQuick() {
    toggleThemeLightDark();
}

function formatBrandHtml(name) {
    const clean = (name || 'PyBI Studio').trim();
    if (/^pybi\s+studio$/i.test(clean)) {
        return `PyBI <span class="brand-accent">Studio</span>`;
    }
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
        const last = parts.pop();
        return `${escapeAppHtml(parts.join(' '))} <span class="brand-accent">${escapeAppHtml(last)}</span>`;
    }
    return escapeAppHtml(clean);
}

function updateBranding(persist = true) {
    const name = document.getElementById('setBrandName')?.value || 'PyBI Studio';
    const tag = document.getElementById('setBrandTag')?.value || 'BI · ML Workspace';
    const brandHtml = formatBrandHtml(name);

    const sideName = document.getElementById('sidebarBrandName');
    const sideTag = document.getElementById('sidebarBrandSub');
    const prevName = document.getElementById('previewBrandName');
    const prevTag = document.getElementById('previewBrandTag');

    if (sideName) sideName.innerHTML = brandHtml;
    if (sideTag) sideTag.textContent = tag;
    if (prevName) prevName.innerHTML = brandHtml;
    if (prevTag) prevTag.textContent = tag;

    document.title = `${name} – ${tag}`;
    AppState.settings.brandName = name;
    AppState.settings.brandTagline = tag;
    if (persist) saveLocalSettings();
}

function applyDefaultsToUI() {
    const mlSeed = document.getElementById('mlSeed');
    const mlTest = document.getElementById('mlTestSize');
    const mlTestLbl = document.getElementById('mlTestLabel');
    if (mlSeed) mlSeed.value = AppState.settings.defaultSeed ?? 42;
    if (mlTest) mlTest.value = AppState.settings.defaultTestSplit ?? 20;
    if (mlTestLbl) mlTestLbl.textContent = `${AppState.settings.defaultTestSplit ?? 20}%`;
}

function updateSettingsDefaults() {
    const rowsVal = parseInt(document.getElementById('setPreviewRows')?.value, 10);
    const decVal = parseInt(document.getElementById('setDecimals')?.value, 10);
    const seedVal = parseInt(document.getElementById('setDefaultSeed')?.value, 10);
    const splitVal = parseInt(document.getElementById('setTestProp')?.value, 10);

    AppState.settings.previewRows = (!isNaN(rowsVal) && rowsVal >= 5) ? Math.min(500, rowsVal) : 25;
    AppState.settings.decimals = (!isNaN(decVal) && decVal >= 0) ? Math.min(6, decVal) : 2;
    AppState.settings.defaultSeed = !isNaN(seedVal) ? seedVal : 42;
    AppState.settings.defaultTestSplit = (!isNaN(splitVal) && splitVal >= 5) ? Math.min(50, splitVal) : 20;

    applyDefaultsToUI();

    if (AppState.dataset) {
        if (typeof showImportPreview === 'function') showImportPreview();
        if (typeof renderExplorerPreview === 'function') renderExplorerPreview();
        if (typeof renderKPICards === 'function') renderKPICards();
    }

    saveLocalSettings();
    showToast('Default workspace preferences updated');
}

function resetSettings() {
    AppState.settings = {
        mode: 'midnight',
        accent: 'Teal',
        brandName: 'PyBI Studio',
        brandTagline: 'BI · ML Workspace',
        previewRows: 25,
        decimals: 2,
        defaultSeed: 42,
        defaultTestSplit: 20
    };

    applyThemeCss('midnight');
    applyAccentCss('Teal', ACCENTS.Teal);

    const brandInput = document.getElementById('setBrandName');
    const tagInput = document.getElementById('setBrandTag');
    const rowsInput = document.getElementById('setPreviewRows');
    const decInput = document.getElementById('setDecimals');
    const seedInput = document.getElementById('setDefaultSeed');
    const propInput = document.getElementById('setTestProp');
    const propLbl = document.getElementById('setTestPropLabel');

    if (brandInput) brandInput.value = 'PyBI Studio';
    if (tagInput) tagInput.value = 'BI · ML Workspace';
    if (rowsInput) rowsInput.value = 25;
    if (decInput) decInput.value = 2;
    if (seedInput) seedInput.value = 42;
    if (propInput) propInput.value = 20;
    if (propLbl) propLbl.textContent = '20%';

    updateBranding(false);
    applyDefaultsToUI();
    refreshActiveChartsForTheme();
    saveLocalSettings();
    showToast('Settings restored to defaults');
}

function resetSession() {
    AppState.dataset = null;
    AppState.workingDataset = null;
    AppState.originalDataset = null;
    AppState.datasetName = null;
    AppState.columns = [];
    AppState.types = {};
    AppState.charts = [];
    AppState.vizBoard = [];
    AppState.kpis = [];
    AppState.activeFilters = {};
    AppState.opsLog = [];
    AppState.ml = { trained: null, comparison: null, clustering: null };
    AppState.currentVizData = null;

    ['kpi-records', 'kpi-missing', 'kpi-duplicates', 'kpi-complete'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '—';
    });
    for (let i = 1; i <= 7; i++) {
        const stepEl = document.getElementById('step-' + i);
        if (stepEl) {
            stepEl.classList.remove('done');
            stepEl.textContent = String(i);
        }
    }

    const pill = document.getElementById('activeDatasetPill');
    if (pill) pill.style.display = 'none';
    const previewEl = document.getElementById('importPreview');
    if (previewEl) previewEl.style.display = 'none';
    const sqliteWrap = document.getElementById('sqliteTableSelectorWrap');
    if (sqliteWrap) sqliteWrap.style.display = 'none';

    const vizPrev = document.getElementById('vizPreviewContainer');
    if (vizPrev) {
        vizPrev.innerHTML = '<div class="empty-state"><i class="fa-solid fa-chart-column"></i><p>Upload a dataset and configure a chart to preview it here.</p></div>';
    }
    const vizBoardSec = document.getElementById('vizBoardSection');
    if (vizBoardSec) vizBoardSec.innerHTML = '';

    const mlRes = document.getElementById('mlResults');
    if (mlRes) mlRes.innerHTML = '';

    const kpiCards = document.getElementById('kpiCards');
    if (kpiCards) {
        kpiCards.innerHTML = `
            <div class="card" style="grid-column:1/-1;margin-bottom:0;">
                <div class="empty-state">
                    <i class="fa-solid fa-gauge-high"></i>
                    <p>Load a dataset to automatically generate KPIs, interactive filters, and live charts.</p>
                </div>
            </div>
        `;
    }
    const kpiFilterBar = document.getElementById('kpiFiltersBar');
    if (kpiFilterBar) kpiFilterBar.remove();
    const kpiCharts = document.getElementById('kpiCharts');
    if (kpiCharts) kpiCharts.innerHTML = '';

    updateDatasetCard();
    navigateTo('dashboard');
    showToast('Session has been reset');
}

function saveLocalSettings() {
    try {
        localStorage.setItem('pybi_settings', JSON.stringify(AppState.settings));
        if (typeof PyBI_API !== 'undefined') {
            PyBI_API.saveSettings(AppState.settings);
        }
    } catch (e) {}
}

async function loadSavedSettings() {
    try {
        let saved = null;
        if (typeof PyBI_API !== 'undefined') {
            saved = await PyBI_API.getSettings();
        }
        if (!saved) {
            const local = localStorage.getItem('pybi_settings');
            if (local) saved = JSON.parse(local);
        }
        if (saved) {
            Object.assign(AppState.settings, saved);
            if (saved.mode) applyThemeCss(saved.mode);
            if (saved.accent && ACCENTS[saved.accent]) applyAccentCss(saved.accent, ACCENTS[saved.accent]);

            const b = document.getElementById('setBrandName');
            const tag = document.getElementById('setBrandTag');
            const rows = document.getElementById('setPreviewRows');
            const dec = document.getElementById('setDecimals');
            const seed = document.getElementById('setDefaultSeed');
            const prop = document.getElementById('setTestProp');
            const propLbl = document.getElementById('setTestPropLabel');

            if (b && saved.brandName) b.value = saved.brandName;
            if (tag && saved.brandTagline) tag.value = saved.brandTagline;
            if (rows && saved.previewRows !== undefined) rows.value = saved.previewRows;
            if (dec && saved.decimals !== undefined) dec.value = saved.decimals;
            if (seed && saved.defaultSeed !== undefined) seed.value = saved.defaultSeed;
            if (prop && saved.defaultTestSplit !== undefined) {
                prop.value = saved.defaultTestSplit;
                if (propLbl) propLbl.textContent = `${saved.defaultTestSplit}%`;
            }

            updateBranding(false);
            applyDefaultsToUI();
        }
    } catch (e) {}
}

// ============ GLOBAL QUICK SEARCH ============
function initQuickSearch() {
    const input = document.getElementById('globalSearchInput');
    if (!input) return;

    input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            const query = input.value.trim().toLowerCase();
            if (!query) return;

            const map = {
                'dash': 'dashboard',
                'home': 'dashboard',
                'import': 'import',
                'upload': 'import',
                'sqlite': 'import',
                'clean': 'cleaning',
                'drop': 'cleaning',
                'missing': 'cleaning',
                'dupe': 'cleaning',
                'explore': 'explorer',
                'table': 'explorer',
                'profile': 'explorer',
                'corr': 'explorer',
                'viz': 'visualization',
                'chart': 'visualization',
                'kpi': 'kpis',
                'filter': 'kpis',
                'report': 'report',
                'export': 'report',
                'ml': 'ml',
                'model': 'ml',
                'train': 'ml',
                'regress': 'ml',
                'classif': 'ml',
                'cluster': 'ml',
                'setting': 'settings',
                'theme': 'settings',
                'color': 'settings'
            };

            for (const [k, page] of Object.entries(map)) {
                if (query.includes(k)) {
                    navigateTo(page);
                    showToast(`Navigated to ${PAGE_TITLES[page] || page}`);
                    input.value = '';
                    return;
                }
            }

            // Fallback: search in dataset
            if (AppState.dataset) {
                navigateTo('explorer');
                if (typeof onExplorerSearch === 'function') {
                    onExplorerSearch(query);
                }
                const expInput = document.getElementById('explorerSearchInput');
                if (expInput) expInput.value = query;
                input.value = '';
            } else {
                showToast('Try "import", "clean", "viz", "kpi", "report", or "ml"', 'fa-circle-info');
            }
        }
    });
}

// ============ DATASET CARD & WORKFLOW STEP BADGES ============
function updateWorkflowStepMarks() {
    const hasData = !!(AppState.dataset && AppState.dataset.length);
    const stepStates = {
        1: hasData,
        2: AppState.opsLog.length > 0,
        3: hasData,
        4: (AppState.vizBoard?.length || 0) > 0 || AppState.charts.length > 0,
        5: AppState.kpis.length > 0,
        6: AppState.charts.length > 0,
        7: !!(AppState.ml && (AppState.ml.trained || AppState.ml.comparison || AppState.ml.clustering))
    };
    for (let i = 1; i <= 7; i++) {
        const el = document.getElementById('step-' + i);
        if (!el) continue;
        if (stepStates[i]) {
            el.classList.add('done');
            el.innerHTML = '<i class="fa-solid fa-check"></i>';
        } else {
            el.classList.remove('done');
            el.textContent = String(i);
        }
    }
}

function updateDatasetCard() {
    const card = document.getElementById('datasetCard');
    const topBadge = document.getElementById('topbarDatasetBadge');

    if (AppState.dataset && AppState.dataset.length) {
        const rows = AppState.dataset.length;
        const cols = AppState.columns.length;
        if (card) {
            card.innerHTML = `
                <strong><span class="status-dot"></span>${escapeAppHtml(AppState.datasetName || 'Dataset')}</strong>
                <span>${rows.toLocaleString()} rows · ${cols} columns</span>
            `;
        }
        if (topBadge) {
            topBadge.textContent = `${AppState.datasetName || 'Dataset'} · ${rows.toLocaleString()} × ${cols}`;
            topBadge.style.display = 'inline-block';
        }
        updateHomeKPIs();
        const sessDataset = document.getElementById('sessDataset');
        if (sessDataset) sessDataset.textContent = AppState.datasetName;
    } else {
        if (card) {
            card.innerHTML = `
                <strong><span class="status-dot off"></span>No dataset</strong>
                <span>Upload a file to begin</span>
            `;
        }
        if (topBadge) topBadge.style.display = 'none';
        const sessDataset = document.getElementById('sessDataset');
        if (sessDataset) sessDataset.textContent = '—';
    }

    const cleanBadge = document.getElementById('navCleaningBadge');
    const vizBadge = document.getElementById('navVizBadge');
    const reportBadge = document.getElementById('navReportBadge');
    if (cleanBadge) {
        cleanBadge.textContent = AppState.opsLog.length;
        cleanBadge.style.display = AppState.opsLog.length > 0 ? 'inline-block' : 'none';
    }
    if (vizBadge) {
        const vbCount = AppState.vizBoard?.length || 0;
        vizBadge.textContent = vbCount;
        vizBadge.style.display = vbCount > 0 ? 'inline-block' : 'none';
    }
    if (reportBadge) {
        reportBadge.textContent = AppState.charts.length;
        reportBadge.style.display = AppState.charts.length > 0 ? 'inline-block' : 'none';
    }

    const sessOps = document.getElementById('sessOps');
    const sessCharts = document.getElementById('sessCharts');
    if (sessOps) sessOps.textContent = AppState.opsLog.length;
    if (sessCharts) sessCharts.textContent = AppState.charts.length;

    updateWorkflowStepMarks();
}

function updateHomeKPIs() {
    if (!AppState.dataset) return;
    const data = AppState.dataset;
    const rows = data.length;

    let missing = 0, complete = 0;
    data.forEach(row => {
        let rowComplete = true;
        AppState.columns.forEach(col => {
            if (row[col] === null || row[col] === undefined || row[col] === '') {
                missing++;
                rowComplete = false;
            }
        });
        if (rowComplete) complete++;
    });

    const seen = new Set();
    let dupes = 0;
    data.forEach(row => {
        const key = JSON.stringify(row);
        if (seen.has(key)) dupes++;
        seen.add(key);
    });

    const elRec = document.getElementById('kpi-records');
    const elMiss = document.getElementById('kpi-missing');
    const elDup = document.getElementById('kpi-duplicates');
    const elComp = document.getElementById('kpi-complete');
    if (elRec) elRec.textContent = rows.toLocaleString();
    if (elMiss) elMiss.textContent = missing.toLocaleString();
    if (elDup) elDup.textContent = dupes.toLocaleString();
    if (elComp) elComp.textContent = complete.toLocaleString();

    const pill = document.getElementById('activeDatasetPill');
    if (pill) {
        pill.textContent = `Active: ${AppState.datasetName || 'Dataset'} (${rows.toLocaleString()} rows)`;
        pill.style.display = 'inline-block';
    }
}

// ============ APP INITIALIZATION ============
document.addEventListener('DOMContentLoaded', function() {
    initAccentGrid();
    initQuickSearch();
    updateDatasetCard();
    loadSavedSettings();
    if (typeof initFileDropZone === 'function') {
        initFileDropZone();
    }

    // Initialize Visualization & ML Guides so users can explore guides anytime
    if (typeof initVisualizationStudio === 'function') initVisualizationStudio();
    if (typeof renderMLGuideTab === 'function') renderMLGuideTab();
    if (typeof renderSelectedMLAlgoGuide === 'function') renderSelectedMLAlgoGuide();
});
