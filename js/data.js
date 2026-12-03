/* ====================================================================
   PyBI Studio – Data Handling & Cleaning (data.js)
   File upload, CSV/Excel parsing, sample data, and data cleaning engine
   ==================================================================== */

// ============ CSV PARSER ============
function parseCSV(text) {
    const cleanText = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!cleanText) return { columns: [], data: [] };

    // Auto-detect delimiter on first line
    const firstNewline = cleanText.search(/\r?\n/);
    const firstLine = firstNewline >= 0 ? cleanText.slice(0, firstNewline) : cleanText;
    const delims = [',', ';', '\t', '|'];
    let bestDelim = ',';
    let maxCols = 0;
    for (const d of delims) {
        const count = (firstLine.match(new RegExp('\\' + d, 'g')) || []).length;
        if (count > maxCols) { maxCols = count; bestDelim = d; }
    }

    // Parse full CSV respecting quotes and embedded newlines
    const rows = [];
    let currentRow = [];
    let currentVal = '';
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i++) {
        const ch = cleanText[i];
        if (ch === '"') {
            if (inQuotes && i + 1 < cleanText.length && cleanText[i + 1] === '"') {
                currentVal += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === bestDelim && !inQuotes) {
            currentRow.push(currentVal.trim());
            currentVal = '';
        } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
            if (ch === '\r' && cleanText[i + 1] === '\n') i++;
            currentRow.push(currentVal.trim());
            if (currentRow.some(cell => cell !== '')) {
                rows.push(currentRow);
            }
            currentRow = [];
            currentVal = '';
        } else {
            currentVal += ch;
        }
    }
    currentRow.push(currentVal.trim());
    if (currentRow.some(cell => cell !== '')) {
        rows.push(currentRow);
    }

    if (rows.length < 2) return { columns: [], data: [] };

    const headers = rows[0];
    const data = [];
    for (let i = 1; i < rows.length; i++) {
        const values = rows[i];
        if (values.length === headers.length) {
            const row = {};
            headers.forEach((h, idx) => {
                const v = values[idx];
                if (v === '' || v === 'null' || v === 'NA' || v === 'NaN') {
                    row[h] = null;
                } else if (!isNaN(Number(v)) && v.trim() !== '') {
                    row[h] = Number(v);
                } else {
                    row[h] = v;
                }
            });
            data.push(row);
        }
    }
    return { columns: headers, data };
}

// ============ TYPE DETECTION ============
function detectTypes(columns, data) {
    const types = {};
    const sample = data.slice(0, 100);
    columns.forEach(col => {
        const vals = sample.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== '');
        if (vals.length === 0) { types[col] = 'categorical'; return; }

        const allBoolType = vals.every(v => typeof v === 'boolean');
        if (allBoolType) { types[col] = 'boolean'; return; }

        const boolVals = new Set(vals.map(v => String(v).trim().toLowerCase()));
        if (boolVals.size <= 3 && [...boolVals].every(v => ['true', 'false', 'yes', 'no'].includes(v))) {
            types[col] = 'boolean'; return;
        }

        const allNum = vals.every(v =>
            (typeof v === 'number' && !isNaN(v)) ||
            (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)))
        );
        if (allNum) { types[col] = 'numeric'; return; }

        const datePattern = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/;
        const allDate = vals.every(v => datePattern.test(String(v)));
        if (allDate) { types[col] = 'datetime'; return; }

        if (boolVals.size <= 3 && [...boolVals].every(v => ['0', '1'].includes(v))) {
            types[col] = 'boolean'; return;
        }
        types[col] = 'categorical';
    });
    return types;
}

// ============ FILE UPLOAD ============
let _lastUploadedFile = null;

async function handleFileUpload(event, table = null) {
    const file = event.target?.files?.[0];
    if (!file) return;
    _lastUploadedFile = file;
    if (event.target && 'value' in event.target) {
        try { event.target.value = ''; } catch (_) {}
    }

    showToast(`Uploading ${file.name}...`, 'fa-spinner');

    try {
        // Try backend upload first
        const apiRes = await PyBI_API.uploadFile(file, table);
        if (apiRes && apiRes.data) {
            handleSqliteTablesUI(apiRes.tables, apiRes.activeTable);
            setDataset(apiRes.data, apiRes.columns, apiRes.name, apiRes.types);
            if (AppState.currentPage === 'dashboard') {
                navigateTo('import');
            }
            return;
        }
    } catch (e) {
        console.warn('Backend upload fallback:', e);
    }

    // Client-side fallback (CSV and JSON)
    const lowerName = file.name.toLowerCase();
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        if (lowerName.endsWith('.json')) {
            try {
                const parsed = JSON.parse(text);
                const rows = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.data) ? parsed.data : []);
                if (!rows.length || typeof rows[0] !== 'object') {
                    showToast('JSON must contain an array of record objects', 'fa-triangle-exclamation');
                    return;
                }
                const cols = Object.keys(rows[0]);
                setDataset(rows, cols, file.name);
                if (AppState.currentPage === 'dashboard') navigateTo('import');
                return;
            } catch (err) {
                showToast('Invalid JSON file format', 'fa-triangle-exclamation');
                return;
            }
        }
        const { columns, data } = parseCSV(text);
        if (data.length === 0) {
            showToast('Could not parse file. Ensure FastAPI backend is running for Excel/SQLite.', 'fa-triangle-exclamation');
            return;
        }
        setDataset(data, columns, file.name);
        if (AppState.currentPage === 'dashboard') navigateTo('import');
    };
    reader.readAsText(file);
}

function handleSqliteTablesUI(tables, activeTable) {
    const wrap = document.getElementById('sqliteTableSelectorWrap');
    const sel = document.getElementById('sqliteTableSelect');
    if (!wrap || !sel) return;
    if (Array.isArray(tables) && tables.length > 1) {
        sel.innerHTML = tables.map(t => `<option value="${escapeDataHtml(t)}" ${t === activeTable ? 'selected' : ''}>${escapeDataHtml(t)}</option>`).join('');
        wrap.style.display = 'block';
    } else {
        wrap.style.display = 'none';
    }
}

async function loadSelectedSqliteTable() {
    const sel = document.getElementById('sqliteTableSelect');
    if (!sel || !_lastUploadedFile) return;
    await handleFileUpload({ target: { files: [_lastUploadedFile] } }, sel.value);
}

// ============ DATASET INITIALIZATION ============
function syncAllDatasetViews() {
    updateDatasetCard();
    showImportPreview();
    renderCleaning();
    if (typeof renderExplorer === 'function') renderExplorer();
    if (typeof populateVizSelects === 'function') populateVizSelects();
    if (typeof populateKPISelects === 'function') populateKPISelects();
    if (typeof initMLSelectors === 'function') initMLSelectors();
}

function setDataset(data, columns, name, types) {
    AppState.originalDataset = JSON.parse(JSON.stringify(data));
    AppState.originalColumns = [...columns];
    AppState.workingDataset = data;
    AppState.workingColumns = [...columns];
    AppState.dataset = data;
    AppState.columns = [...columns];
    AppState.datasetName = name;
    AppState.types = types || detectTypes(columns, data);
    AppState.opsLog = [];
    AppState.activeFilters = {};

    const cleanedToggle = document.getElementById('useCleanedToggle');
    if (cleanedToggle) cleanedToggle.checked = true;

    syncAllDatasetViews();

    showToast(`Loaded ${name} (${data.length.toLocaleString()} rows × ${columns.length} columns)`);
}

function toggleCleaned() {
    if (!AppState.originalDataset) return;
    const useCleaned = document.getElementById('useCleanedToggle')?.checked ?? true;
    if (useCleaned) {
        AppState.dataset = AppState.workingDataset || JSON.parse(JSON.stringify(AppState.originalDataset));
        AppState.columns = AppState.workingColumns ? [...AppState.workingColumns] : Object.keys(AppState.dataset[0] || {});
    } else {
        AppState.dataset = JSON.parse(JSON.stringify(AppState.originalDataset));
        AppState.columns = AppState.originalColumns ? [...AppState.originalColumns] : Object.keys(AppState.dataset[0] || {});
    }
    AppState.types = detectTypes(AppState.columns, AppState.dataset);
    syncAllDatasetViews();
    showToast(useCleaned ? 'Using cleaned working dataset' : 'Viewing original unmodified dataset');
}

// ============ DATASET EXPORT ENGINE ============
async function exportActiveDataset(format = 'csv') {
    if (!AppState.dataset || !AppState.dataset.length) {
        showToast('No active dataset to export', 'fa-triangle-exclamation');
        return;
    }

    const baseName = (AppState.datasetName || 'dataset').replace(/\.[^/.]+$/, "");
    const filename = `${baseName}_export`;
    showToast(`Exporting ${format.toUpperCase()}...`, 'fa-spinner');

    try {
        const exported = await PyBI_API.exportData(AppState.dataset, format, filename);
        if (exported) {
            showToast(`Exported as ${format.toUpperCase()}`);
            return;
        }
    } catch (e) {
        console.warn('Backend export fallback:', e);
    }

    // Client-side fallback
    if (format === 'json') {
        const str = JSON.stringify(AppState.dataset, null, 2);
        const blob = new Blob([str], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Downloaded JSON export');
    } else {
        exportFilteredCSV();
    }
}

// ============ IMPORT PREVIEW ============
function showImportPreview() {
    const data = AppState.dataset;
    const cols = AppState.columns;
    if (!data) return;

    const previewEl = document.getElementById('importPreview');
    if (previewEl) previewEl.style.display = 'block';

    let missing = 0;
    data.forEach(r => cols.forEach(c => { if (r[c] === null || r[c] === undefined || r[c] === '') missing++; }));
    const seen = new Set();
    let dupes = 0;
    data.forEach(r => { const k = JSON.stringify(r); if (seen.has(k)) dupes++; seen.add(k); });

    const metricsEl = document.getElementById('importMetrics');
    if (metricsEl) {
        metricsEl.innerHTML = `
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Records</span><span class="kpi-icon"><i class="fa-solid fa-layer-group"></i></span></div><div class="kpi-value">${data.length.toLocaleString()}</div><div class="kpi-sub">Total rows</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Columns</span><span class="kpi-icon"><i class="fa-solid fa-table-columns"></i></span></div><div class="kpi-value">${cols.length}</div><div class="kpi-sub">Detected fields</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Missing Cells</span><span class="kpi-icon"><i class="fa-solid fa-circle-xmark"></i></span></div><div class="kpi-value">${missing.toLocaleString()}</div><div class="kpi-sub">${((missing/(data.length*cols.length||1))*100).toFixed(1)}% of cells</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Duplicates</span><span class="kpi-icon"><i class="fa-solid fa-clone"></i></span></div><div class="kpi-value">${dupes.toLocaleString()}</div><div class="kpi-sub">Identical rows</div></div>
        `;
    }

    const limit = typeof getPreviewRowLimit === 'function' ? getPreviewRowLimit() : 25;
    renderDataTable('importTable', data, cols, limit);
}

// ============ DATA TABLE COMPONENT ============
function renderDataTable(containerId, data, columns, maxRows = 25) {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!data || !data.length) {
        container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-table"></i><p>No records to display</p></div>';
        return;
    }

    const rows = data.slice(0, maxRows);
    let html = '<div class="data-table-container"><table><thead><tr>';
    columns.forEach(c => {
        const type = AppState.types[c] || 'categorical';
        html += `<th><div style="display:flex;align-items:center;gap:6px;"><span>${escapeDataHtml(c)}</span><span class="profile-card-type ${escapeDataHtml(type)}" style="font-size:9px;">${escapeDataHtml(type)}</span></div></th>`;
    });
    html += '</tr></thead><tbody>';
    rows.forEach(row => {
        html += '<tr>';
        columns.forEach(c => {
            let v = row[c];
            if (v === null || v === undefined || v === '') {
                v = '<span style="color:var(--red);opacity:.7;font-style:italic;">null</span>';
            } else if (typeof v === 'number') {
                v = v.toLocaleString(undefined, { maximumFractionDigits: typeof getDecimalPlaces === 'function' ? getDecimalPlaces() : 2 });
            } else {
                v = escapeDataHtml(v);
            }
            html += `<td>${v}</td>`;
        });
        html += '</tr>';
    });
    html += '</tbody></table></div>';
    if (data.length > maxRows) {
        html += `<p class="text-muted" style="margin-top:8px;font-size:12px;">Showing first ${maxRows} of ${data.length.toLocaleString()} rows</p>`;
    }
    container.innerHTML = html;
}

// ============ DATA CLEANING STUDIO ============
function renderCleaning() {
    if (!AppState.dataset) return;
    const origCount = AppState.originalDataset ? AppState.originalDataset.length : AppState.dataset.length;
    const currentCount = AppState.dataset.length;

    const elOrig = document.getElementById('cleanOrigCount');
    const elWork = document.getElementById('cleanWorkCount');
    const elOps = document.getElementById('cleanOpsCount');
    if (elOrig) elOrig.textContent = `Original: ${origCount.toLocaleString()} rows`;
    if (elWork) elWork.textContent = `Cleaned: ${currentCount.toLocaleString()} rows`;
    if (elOps) elOps.textContent = `${AppState.opsLog.length} operation(s)`;

    // Tab 1: Overview
    renderCleaningOverview();
    // Tab 2: Missing Values
    renderCleaningMissing();
    // Tab 3: Duplicates
    renderCleaningDuplicates();
    // Tab 4: Drop Columns
    renderCleaningColumns();
    // Tab 5: Operations Log
    renderCleaningLog();
}

function renderCleaningOverview() {
    const container = document.getElementById('cleaningOverview');
    if (!container || !AppState.dataset) return;

    const data = AppState.dataset;
    const cols = AppState.columns;

    let missing = 0;
    data.forEach(r => cols.forEach(c => { if (r[c] === null || r[c] === undefined || r[c] === '') missing++; }));
    const totalCells = data.length * cols.length;

    const seen = new Set();
    let dupes = 0;
    data.forEach(r => { const k = JSON.stringify(r); if (seen.has(k)) dupes++; seen.add(k); });

    const allStats = cols.map(c => computeColumnStats(c));

    let html = `
        <div class="kpi-row" style="margin-bottom:20px;">
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Current Rows</span></div><div class="kpi-value">${data.length.toLocaleString()}</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Current Columns</span></div><div class="kpi-value">${cols.length}</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Missing Cells</span></div><div class="kpi-value">${missing.toLocaleString()}</div><div class="kpi-sub">${((missing/(totalCells||1))*100).toFixed(1)}%</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Duplicate Rows</span></div><div class="kpi-value">${dupes.toLocaleString()}</div></div>
        </div>
        <h3><i class="fa-solid fa-table"></i> Cleaned Data Preview</h3>
        <div id="cleanTablePreview" style="margin-top:12px;"></div>

        <h3 style="margin-top:24px;"><i class="fa-solid fa-square-root-variable"></i> Column Statistics Summary (Min, Median, Mean, Std Dev, Quartiles)</h3>
        <p class="text-muted" style="margin-bottom:10px;">Live descriptive statistics calculated on the current working dataset.</p>
        <div class="table-responsive" style="max-height:360px;">
            <table>
                <thead>
                    <tr>
                        <th>Column</th>
                        <th>Type</th>
                        <th>Valid</th>
                        <th>Missing</th>
                        <th>Unique</th>
                        <th>Min</th>
                        <th>Q1 (25%)</th>
                        <th>Median (50%)</th>
                        <th>Mean</th>
                        <th>Q3 (75%)</th>
                        <th>Max</th>
                        <th>Std Dev</th>
                        <th>IQR</th>
                    </tr>
                </thead>
                <tbody>
                    ${allStats.map(s => `
                        <tr>
                            <td><b>${escapeDataHtml(s.column)}</b></td>
                            <td><span class="profile-card-type ${s.type}" style="font-size:9px;">${escapeDataHtml(s.type)}</span></td>
                            <td>${s.validCount.toLocaleString()}</td>
                            <td style="${s.missing > 0 ? 'color:var(--orange);font-weight:600;' : ''}">${s.missing.toLocaleString()} (${s.pct}%)</td>
                            <td>${s.unique.toLocaleString()}</td>
                            <td>${s.min !== null ? formatImputeValue(Number(s.min.toFixed(3))) : '—'}</td>
                            <td>${s.q1 !== null ? formatImputeValue(Number(s.q1.toFixed(3))) : '—'}</td>
                            <td>${s.median !== null ? formatImputeValue(Number(s.median.toFixed(3))) : '—'}</td>
                            <td>${s.mean !== null ? formatImputeValue(Number(s.mean.toFixed(3))) : '—'}</td>
                            <td>${s.q3 !== null ? formatImputeValue(Number(s.q3.toFixed(3))) : '—'}</td>
                            <td>${s.max !== null ? formatImputeValue(Number(s.max.toFixed(3))) : '—'}</td>
                            <td>${s.std !== null ? formatImputeValue(Number(s.std.toFixed(3))) : '—'}</td>
                            <td>${s.iqr !== null ? formatImputeValue(Number(s.iqr.toFixed(3))) : '—'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
    container.innerHTML = html;
    renderDataTable('cleanTablePreview', data, cols, 15);
}

function isMissingCellValue(v) {
    return v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v));
}

function escapeDataHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatImputeValue(val) {
    if (val === null || val === undefined) return '—';
    if (typeof val === 'number') {
        return Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 4 });
    }
    return `'${String(val)}'`;
}

function computeColumnStats(col) {
    const data = AppState.dataset || [];
    const type = AppState.types[col] || 'categorical';
    const validVals = [];
    let missingCount = 0;
    let placeholderCount = 0;
    const placeholders = new Set(['unknown', 'n/a', 'na', 'none', 'null', '-', '?']);

    data.forEach(r => {
        const v = r[col];
        if (isMissingCellValue(v)) {
            missingCount++;
        } else {
            validVals.push(v);
            if (typeof v === 'string' && placeholders.has(v.trim().toLowerCase())) {
                placeholderCount++;
            }
        }
    });

    const missingPct = data.length ? ((missingCount / data.length) * 100).toFixed(1) : '0.0';
    let min = null;
    let max = null;
    let q1 = null;
    let q3 = null;
    let iqr = null;
    let range = null;
    let sum = null;
    let mean = null;
    let median = null;
    let variance = null;
    let std = null;
    let skewness = null;
    let zerosCount = 0;
    let negativesCount = 0;

    if (type === 'numeric') {
        const nums = validVals.map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
        const n = nums.length;
        if (n > 0) {
            min = nums[0];
            max = nums[n - 1];
            range = max - min;
            sum = nums.reduce((a, b) => a + b, 0);
            mean = sum / n;
            const mid = Math.floor(n / 2);
            median = n % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
            q1 = nums[Math.floor((n - 1) * 0.25)];
            q3 = nums[Math.floor((n - 1) * 0.75)];
            iqr = q3 - q1;
            variance = nums.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
            std = Math.sqrt(variance);
            skewness = std > 0 ? (nums.reduce((acc, v) => acc + Math.pow((v - mean) / std, 3), 0) / n) : 0;
            zerosCount = nums.filter(v => v === 0).length;
            negativesCount = nums.filter(v => v < 0).length;
        }
    }

    const counts = {};
    const rawByKey = {};
    validVals.forEach(v => {
        const key = String(v);
        counts[key] = (counts[key] || 0) + 1;
        if (!(key in rawByKey)) rawByKey[key] = v;
    });
    const sortedKeys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const topKey = sortedKeys[0];
    const leastKey = sortedKeys.length > 1 ? sortedKeys[sortedKeys.length - 1] : undefined;
    const mode = topKey !== undefined ? rawByKey[topKey] : (type === 'numeric' ? 0 : 'Unknown');
    const modeFreq = topKey !== undefined ? counts[topKey] : 0;
    const modePct = validVals.length ? ((modeFreq / validVals.length) * 100).toFixed(1) : '0.0';
    const leastCommon = leastKey !== undefined ? rawByKey[leastKey] : null;
    const leastCount = leastKey !== undefined ? counts[leastKey] : 0;

    return {
        column: col,
        type,
        totalRows: data.length,
        validCount: validVals.length,
        missing: missingCount,
        pct: missingPct,
        placeholderCount,
        unique: sortedKeys.length,
        min,
        q1,
        median,
        mean,
        q3,
        max,
        iqr,
        range,
        sum,
        variance,
        std,
        skewness,
        zerosCount,
        negativesCount,
        mode,
        modeFreq,
        modePct,
        leastCommon,
        leastCount,
        firstValid: validVals.length ? validVals[0] : (type === 'numeric' ? 0 : 'Unknown')
    };
}

function computeColumnImputeInfo(col) {
    const s = computeColumnStats(col);
    const constantDefault = s.type === 'numeric' ? 0 : 'Unknown';

    let recommendedStrat = 'constant';
    let recommendedReason = `Uses ${formatImputeValue(constantDefault)} as a safe fallback`;
    if (s.type === 'numeric' && s.mean !== null && s.median !== null) {
        if (s.std > 0 && Math.abs(s.mean - s.median) > 0.15 * s.std) {
            recommendedStrat = 'median';
            recommendedReason = 'Skewed distribution / outliers detected — Median is safer';
        } else {
            recommendedStrat = 'mean';
            recommendedReason = 'Balanced numeric distribution — Mean preserves average';
        }
    } else if (s.validCount && s.modeFreq > 1 && (s.modeFreq / s.validCount) >= 0.25) {
        recommendedStrat = 'mode';
        recommendedReason = `Dominant value (${((s.modeFreq / s.validCount) * 100).toFixed(0)}%) — Mode preserves common label`;
    } else {
        recommendedStrat = 'constant';
        recommendedReason = `No dominant category — replaces missing with ${formatImputeValue(constantDefault)}`;
    }

    return {
        ...s,
        constantDefault,
        recommendedStrat,
        recommendedReason
    };
}

function resolveFillValue(info, strat, customValueInput = '') {
    if (strat === 'mean') {
        if (info.type !== 'numeric' || info.mean === null) {
            return { applicable: false, fill: null, label: 'Skipped (non-numeric)', warning: 'Mean only applies to numeric columns' };
        }
        const rounded = Number(info.mean.toFixed(4));
        return { applicable: true, fill: rounded, label: formatImputeValue(rounded) };
    }
    if (strat === 'median') {
        if (info.type !== 'numeric' || info.median === null) {
            return { applicable: false, fill: null, label: 'Skipped (non-numeric)', warning: 'Median only applies to numeric columns' };
        }
        const rounded = Number(info.median.toFixed(4));
        return { applicable: true, fill: rounded, label: formatImputeValue(rounded) };
    }
    if (strat === 'mode') {
        return { applicable: true, fill: info.mode, label: formatImputeValue(info.mode) };
    }
    if (strat === 'constant') {
        const trimmed = String(customValueInput ?? '').trim();
        let fill = info.constantDefault;
        if (trimmed !== '') {
            fill = (info.type === 'numeric' && !isNaN(Number(trimmed))) ? Number(trimmed) : trimmed;
        }
        return { applicable: true, fill, label: formatImputeValue(fill) };
    }
    if (strat === 'forward_fill') {
        return {
            applicable: true,
            fill: info.firstValid,
            label: `Previous valid (fallback: ${formatImputeValue(info.firstValid)})`
        };
    }
    return { applicable: false, fill: null, label: 'Drop rows' };
}

function updateMissingPreview() {
    const previewBox = document.getElementById('missingPreviewBox');
    const customWrap = document.getElementById('missingCustomValueWrap');
    const colSel = document.getElementById('missingTargetCol');
    const stratSel = document.getElementById('missingStrategy');
    const customInput = document.getElementById('missingCustomValue');
    if (!previewBox || !colSel || !stratSel || !AppState.dataset) return;

    const col = colSel.value;
    const strat = stratSel.value;
    if (customWrap) {
        customWrap.style.display = strat === 'constant' ? 'block' : 'none';
    }

    const customVal = customInput ? customInput.value : '';
    const targetCols = col === '(all)' ? AppState.columns : [col];
    const infos = targetCols.map(c => computeColumnImputeInfo(c)).filter(i => i.missing > 0);

    if (!infos.length) {
        previewBox.innerHTML = `<span style="color:var(--green);"><i class="fa-solid fa-circle-check"></i> No missing values in the selected target (${escapeDataHtml(col)}).</span>`;
        return;
    }

    if (strat === 'drop') {
        const rowsToDrop = AppState.dataset.filter(r => targetCols.some(c => isMissingCellValue(r[c]))).length;
        previewBox.innerHTML = `
            <i class="fa-solid fa-triangle-exclamation" style="color:var(--orange);"></i>
            <b>Detected Action Preview:</b> Will drop <b>${rowsToDrop.toLocaleString()}</b> row(s) containing missing values in <b>${escapeDataHtml(col)}</b>.
        `;
        return;
    }

    const previewItems = infos.map(info => {
        const res = resolveFillValue(info, strat, customVal);
        const badgeStyle = res.applicable
            ? 'color:var(--accent);font-weight:700;'
            : 'color:var(--orange);font-weight:600;';
        return `<span class="chip" style="margin:2px 6px 2px 0;">
            <b>${escapeDataHtml(info.column)}</b> (${info.missing} cells) → <span style="${badgeStyle}">${escapeDataHtml(res.label)}</span>
        </span>`;
    });

    const hasWarning = infos.some(info => !resolveFillValue(info, strat, customVal).applicable);
    previewBox.innerHTML = `
        <div style="margin-bottom:6px;">
            <i class="fa-solid fa-wand-magic-sparkles" style="color:var(--accent);"></i>
            <b>Detected Replacement Preview (${escapeDataHtml(strat.replace('_', ' '))}):</b>
        </div>
        <div>${previewItems.join('')}</div>
        ${hasWarning ? `<div style="margin-top:6px;font-size:12px;color:var(--orange);">Note: Mean/Median only apply to numeric columns. Non-numeric columns are skipped — choose Mode or Constant ('Unknown') for text columns.</div>` : ''}
    `;
}

function renderCleaningMissing() {
    const container = document.getElementById('cleaningMissing');
    if (!container || !AppState.dataset) return;

    const cols = AppState.columns;
    const allInfos = cols.map(c => computeColumnImputeInfo(c));
    const missingStats = allInfos.filter(s => s.missing > 0);

    let html = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:20px;">
            <div>
                <h3><i class="fa-solid fa-filter-circle-xmark" style="color:var(--orange);"></i> Handle Missing Values</h3>
                <p class="text-muted">Auto-detect missing cells, preview the exact replacement value (Mean, Median, Mode, or 'Unknown'), and apply per column or across all columns.</p>
            </div>
            ${missingStats.length > 0 ? `
                <button class="btn-secondary" onclick="applyRecommendedMissingAll()">
                    <i class="fa-solid fa-sparkles"></i> Auto-Fix All (${missingStats.length} col${missingStats.length === 1 ? '' : 's'})
                </button>
            ` : ''}
        </div>
        <div class="form-row" style="margin-bottom:12px;">
            <div class="form-group" style="flex:1;">
                <label>Target Column</label>
                <select id="missingTargetCol" class="form-select" onchange="updateMissingPreview()">
                    <option value="(all)">(All columns with missing values — ${missingStats.length})</option>
                    ${allInfos.map(info => `<option value="${escapeDataHtml(info.column)}">${escapeDataHtml(info.column)} (${info.type}${info.missing > 0 ? ` · ${info.missing} missing` : ' · clean'})</option>`).join('')}
                </select>
            </div>
            <div class="form-group" style="flex:1;">
                <label>Cleaning Strategy</label>
                <select id="missingStrategy" class="form-select" onchange="updateMissingPreview()">
                    <option value="median">Impute with Median (Numeric only)</option>
                    <option value="mean">Impute with Mean (Numeric only)</option>
                    <option value="mode">Impute with Most Frequent (Mode)</option>
                    <option value="constant">Impute with Constant ('Unknown' / 0 / Custom)</option>
                    <option value="forward_fill">Forward fill (Carry last valid value)</option>
                    <option value="drop">Drop rows with missing values</option>
                </select>
            </div>
            <div class="form-group" id="missingCustomValueWrap" style="flex:1;display:none;">
                <label>Custom Replacement Value (optional)</label>
                <input type="text" id="missingCustomValue" class="form-input" placeholder="Default: 0 (numeric) or Unknown (text)" oninput="updateMissingPreview()">
            </div>
            <div class="form-group" style="display:flex;align-items:flex-end;">
                <button class="btn-primary" onclick="applyMissingStrategy()"><i class="fa-solid fa-wand-magic-sparkles"></i> Apply Strategy</button>
            </div>
        </div>
        <div id="missingPreviewBox" class="explain" style="margin-bottom:18px;"></div>
    `;

    if (missingStats.length === 0) {
        html += `<div class="alert info" style="background:rgba(53,201,139,0.1);border-color:var(--green);color:var(--green);"><i class="fa-solid fa-circle-check"></i> Great job! This dataset has zero missing values.</div>`;
    } else {
        html += `
            <h4>Detected Columns with Missing Values &amp; Candidate Replacements:</h4>
            <div class="table-responsive" style="margin-top:10px;">
                <table>
                    <thead>
                        <tr>
                            <th>Column</th>
                            <th>Missing</th>
                            <th>Detected Mean</th>
                            <th>Detected Median</th>
                            <th>Detected Mode</th>
                            <th>Suggested Replacement</th>
                            <th>Quick Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${missingStats.map(s => {
                            const sugRes = resolveFillValue(s, s.recommendedStrat);
                            return `
                                <tr>
                                    <td>
                                        <b>${escapeDataHtml(s.column)}</b>
                                        <div><span class="profile-card-type ${s.type}" style="font-size:9px;">${escapeDataHtml(s.type)}</span></div>
                                        ${s.placeholderCount > 0 ? `<div style="font-size:10px;color:var(--muted);margin-top:2px;">+${s.placeholderCount} 'Unknown'/N/A</div>` : ''}
                                    </td>
                                    <td style="color:var(--orange);font-weight:600;">${s.missing.toLocaleString()} (${s.pct}%)</td>
                                    <td>
                                        ${s.mean !== null ? formatImputeValue(Number(s.mean.toFixed(4))) : '<span class="text-muted">N/A</span>'}
                                        ${s.std !== null ? `<div style="font-size:10px;color:var(--muted);">Std: ${formatImputeValue(Number(s.std.toFixed(3)))}</div>` : ''}
                                    </td>
                                    <td>
                                        ${s.median !== null ? formatImputeValue(Number(s.median.toFixed(4))) : '<span class="text-muted">N/A</span>'}
                                        ${s.min !== null && s.max !== null ? `<div style="font-size:10px;color:var(--muted);">Min: ${formatImputeValue(Number(s.min.toFixed(2)))} · Max: ${formatImputeValue(Number(s.max.toFixed(2)))}</div>` : ''}
                                    </td>
                                    <td>${escapeDataHtml(formatImputeValue(s.mode))}</td>
                                    <td>
                                        <span class="chip" style="background:rgba(53,201,139,0.14);color:var(--green);">${escapeDataHtml(s.recommendedStrat.toUpperCase())}: ${escapeDataHtml(sugRes.label)}</span>
                                        <div style="font-size:10.5px;color:var(--muted);margin-top:3px;">${escapeDataHtml(s.recommendedReason)}</div>
                                    </td>
                                    <td>
                                        <div style="display:flex;gap:4px;flex-wrap:wrap;">
                                            <button class="btn-sm" data-action="quick-impute" data-col="${escapeDataHtml(s.column)}" data-strat="${escapeDataHtml(s.recommendedStrat)}" onclick="applyQuickImpute(this.dataset.col, this.dataset.strat)">Use ${escapeDataHtml(s.recommendedStrat)}</button>
                                            ${s.type !== 'numeric' ? `<button class="btn-sm" data-col="${escapeDataHtml(s.column)}" onclick="applyQuickImpute(this.dataset.col, 'constant', 'Unknown')">Use 'Unknown'</button>` : ''}
                                            <button class="btn-sm" data-col="${escapeDataHtml(s.column)}" onclick="quickDropMissing(this.dataset.col)">Drop rows</button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    html += `
        <details style="margin-top:18px;">
            <summary style="cursor:pointer;font-size:13px;font-weight:600;color:var(--muted);">
                <i class="fa-solid fa-table-list"></i> Detected Replacement &amp; Statistics Reference for All ${allInfos.length} Columns (Min / Median / Mean / Std / Max / Mode)
            </summary>
            <div class="table-responsive" style="margin-top:10px;max-height:320px;">
                <table>
                    <thead><tr><th>Column</th><th>Type</th><th>Missing</th><th>Min</th><th>Median</th><th>Mean</th><th>Std Dev</th><th>Max</th><th>Mode</th><th>Constant Fallback</th></tr></thead>
                    <tbody>
                        ${allInfos.map(s => `
                            <tr>
                                <td><b>${escapeDataHtml(s.column)}</b></td>
                                <td><span class="profile-card-type ${s.type}" style="font-size:9px;">${escapeDataHtml(s.type)}</span></td>
                                <td>${s.missing.toLocaleString()}</td>
                                <td>${s.min !== null ? formatImputeValue(Number(s.min.toFixed(3))) : '—'}</td>
                                <td>${s.median !== null ? formatImputeValue(Number(s.median.toFixed(4))) : '—'}</td>
                                <td>${s.mean !== null ? formatImputeValue(Number(s.mean.toFixed(4))) : '—'}</td>
                                <td>${s.std !== null ? formatImputeValue(Number(s.std.toFixed(3))) : '—'}</td>
                                <td>${s.max !== null ? formatImputeValue(Number(s.max.toFixed(3))) : '—'}</td>
                                <td>${escapeDataHtml(formatImputeValue(s.mode))}</td>
                                <td>${escapeDataHtml(formatImputeValue(s.constantDefault))}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </details>
    `;

    container.innerHTML = html;
    if (missingStats.length > 0) {
        const firstMissing = missingStats[0];
        const colSel = document.getElementById('missingTargetCol');
        const stratSel = document.getElementById('missingStrategy');
        if (colSel && stratSel) {
            stratSel.value = firstMissing.recommendedStrat;
        }
    }
    updateMissingPreview();
}

function applyImputeToColumn(targetCol, strat, customValueInput = '') {
    const info = computeColumnImputeInfo(targetCol);
    if (info.missing === 0) return { imputed: 0, skipped: false };

    const res = resolveFillValue(info, strat, customValueInput);
    if (!res.applicable) {
        return { imputed: 0, skipped: true, reason: res.warning };
    }

    let imputed = 0;
    let lastVal = res.fill;
    AppState.dataset.forEach(row => {
        if (isMissingCellValue(row[targetCol])) {
            row[targetCol] = strat === 'forward_fill' ? lastVal : res.fill;
            imputed++;
        } else {
            lastVal = row[targetCol];
        }
    });

    if (imputed > 0) {
        AppState.opsLog.push({
            type: 'Impute',
            details: `Imputed ${imputed} cells in '${targetCol}' using ${strat} (${res.label})`,
            time: new Date().toLocaleTimeString()
        });
    }
    return { imputed, skipped: false, label: res.label };
}

function applyQuickImpute(column, strat, customValue = '') {
    if (!AppState.dataset) return;
    const outcome = applyImputeToColumn(column, strat, customValue);
    if (outcome.skipped) {
        showToast(outcome.reason || `Skipped ${column}`, 'fa-triangle-exclamation');
        return;
    }
    showToast(`Replaced ${outcome.imputed} cell(s) in ${column} with ${outcome.label}`);
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
}

function applyRecommendedMissingAll() {
    if (!AppState.dataset) return;
    let totalImputed = 0;
    let colsUpdated = 0;
    AppState.columns.forEach(col => {
        const info = computeColumnImputeInfo(col);
        if (info.missing > 0) {
            const outcome = applyImputeToColumn(col, info.recommendedStrat);
            if (outcome.imputed > 0) {
                totalImputed += outcome.imputed;
                colsUpdated++;
            }
        }
    });
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
    showToast(`Auto-fixed ${totalImputed} missing cell(s) across ${colsUpdated} column(s)`);
}

function applyMissingStrategy() {
    if (!AppState.dataset) return;
    const col = document.getElementById('missingTargetCol').value;
    const strat = document.getElementById('missingStrategy').value;
    const customVal = document.getElementById('missingCustomValue')?.value || '';
    const beforeRows = AppState.dataset.length;

    if (strat === 'drop') {
        if (col === '(all)') {
            AppState.dataset = AppState.dataset.filter(r => AppState.columns.every(c => !isMissingCellValue(r[c])));
        } else {
            AppState.dataset = AppState.dataset.filter(r => !isMissingCellValue(r[col]));
        }
        const dropped = beforeRows - AppState.dataset.length;
        AppState.opsLog.push({ type: 'Drop Missing', details: `Dropped ${dropped} rows in ${col}`, time: new Date().toLocaleTimeString() });
        showToast(`Dropped ${dropped} rows containing nulls.`);
    } else {
        const colsToProcess = col === '(all)' ? AppState.columns : [col];
        let totalImputed = 0;
        let skippedCols = 0;
        colsToProcess.forEach(targetCol => {
            const outcome = applyImputeToColumn(targetCol, strat, customVal);
            if (outcome.skipped) skippedCols++;
            totalImputed += outcome.imputed;
        });
        if (totalImputed === 0 && skippedCols > 0) {
            showToast(`No cells imputed: ${strat} only applies to numeric columns`, 'fa-triangle-exclamation');
        } else {
            showToast(`Imputed ${totalImputed} missing cell(s) using ${strat}`);
        }
    }

    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
}

function quickDropMissing(column) {
    if (!AppState.dataset) return;
    const before = AppState.dataset.length;
    AppState.dataset = AppState.dataset.filter(r => !isMissingCellValue(r[column]));
    const dropped = before - AppState.dataset.length;
    AppState.opsLog.push({ type: 'Drop Missing', details: `Dropped ${dropped} rows in ${column}`, time: new Date().toLocaleTimeString() });
    showToast(`Dropped ${dropped} rows from ${column}`);
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
}

function renderCleaningDuplicates() {
    const container = document.getElementById('cleaningDuplicates');
    if (!container || !AppState.dataset) return;

    const seen = new Set();
    const dupes = [];
    AppState.dataset.forEach((row, i) => {
        const key = JSON.stringify(row);
        if (seen.has(key)) dupes.push(row);
        seen.add(key);
    });

    let html = `
        <div style="margin-bottom:20px;">
            <h3><i class="fa-solid fa-clone" style="color:var(--cyan);"></i> Duplicate Row Detection</h3>
            <p class="text-muted">Find and eliminate identical rows across all columns.</p>
        </div>
        <div class="kpi-row" style="margin-bottom:20px;">
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Duplicate Rows Found</span></div><div class="kpi-value ${dupes.length ? 'text-warn' : ''}">${dupes.length.toLocaleString()}</div></div>
            <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Unique Rows</span></div><div class="kpi-value">${(AppState.dataset.length - dupes.length).toLocaleString()}</div></div>
        </div>
    `;

    if (dupes.length > 0) {
        html += `
            <button class="btn-primary" onclick="removeDuplicates()"><i class="fa-solid fa-trash"></i> Remove All ${dupes.length} Duplicates</button>
            <h4 style="margin-top:20px;">Preview of duplicate rows:</h4>
            <div id="duplicateRowsPreview" style="margin-top:10px;"></div>
        `;
    } else {
        html += `<div class="alert info" style="background:rgba(53,201,139,0.1);border-color:var(--green);color:var(--green);"><i class="fa-solid fa-circle-check"></i> No duplicate rows detected in this dataset.</div>`;
    }
    container.innerHTML = html;
    if (dupes.length > 0) {
        renderDataTable('duplicateRowsPreview', dupes, AppState.columns, 10);
    }
}

function removeDuplicates() {
    if (!AppState.dataset) return;
    const before = AppState.dataset.length;
    const seen = new Set();
    AppState.dataset = AppState.dataset.filter(row => {
        const key = JSON.stringify(row);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    const dropped = before - AppState.dataset.length;
    AppState.opsLog.push({ type: 'Remove Duplicates', details: `Removed ${dropped} duplicate rows`, time: new Date().toLocaleTimeString() });
    showToast(`Removed ${dropped} duplicate rows`);
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
}

function renderCleaningColumns() {
    const container = document.getElementById('cleaningColumns');
    if (!container || !AppState.dataset) return;

    let html = `
        <div style="margin-bottom:20px;">
            <h3><i class="fa-solid fa-table-columns" style="color:var(--violet);"></i> Drop Columns</h3>
            <p class="text-muted">Select unneeded columns or IDs to remove from the working dataset.</p>
        </div>
        <div class="columns-checklist" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-bottom:20px;">
            ${AppState.columns.map(c => `
                <label class="checkbox-card" style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--bg);border:1px solid var(--line);border-radius:10px;cursor:pointer;">
                    <input type="checkbox" name="dropColCheckbox" value="${escapeDataHtml(c)}">
                    <span>${escapeDataHtml(c)}</span>
                </label>
            `).join('')}
        </div>
        <button class="btn-primary" onclick="dropSelectedColumns()"><i class="fa-solid fa-trash-can"></i> Drop Selected Columns</button>
    `;
    container.innerHTML = html;
}

function dropSelectedColumns() {
    const checked = Array.from(document.querySelectorAll('input[name="dropColCheckbox"]:checked')).map(cb => cb.value);
    if (!checked.length) {
        showToast('Please select at least one column to drop', 'fa-triangle-exclamation');
        return;
    }
    if (checked.length >= AppState.columns.length) {
        showToast('Cannot drop every column in the dataset', 'fa-triangle-exclamation');
        return;
    }
    AppState.columns = AppState.columns.filter(c => !checked.includes(c));
    AppState.dataset = AppState.dataset.map(row => {
        const copy = { ...row };
        checked.forEach(c => delete copy[c]);
        return copy;
    });
    AppState.opsLog.push({ type: 'Drop Columns', details: `Dropped columns: ${checked.join(', ')}`, time: new Date().toLocaleTimeString() });
    showToast(`Dropped ${checked.length} column(s)`);
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    syncAllDatasetViews();
}

function renderCleaningLog() {
    const container = document.getElementById('cleaningLog');
    if (!container) return;

    let html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
            <div>
                <h3><i class="fa-solid fa-clock-rotate-left" style="color:var(--accent);"></i> Cleaning Operations Log</h3>
                <p class="text-muted">History of transformations applied to this dataset.</p>
            </div>
            <div style="display:flex;gap:10px;">
                <button class="btn-secondary" onclick="exportCleanedCSV()"><i class="fa-solid fa-file-csv"></i> Export Cleaned CSV</button>
                <button class="btn-secondary" onclick="resetCleaning()"><i class="fa-solid fa-rotate-left"></i> Reset to Original</button>
            </div>
        </div>
    `;

    if (!AppState.opsLog.length) {
        html += `<p class="text-muted">No cleaning operations applied yet. All records are in original state.</p>`;
    } else {
        html += `<div class="steps-list">`;
        AppState.opsLog.forEach((op, i) => {
            html += `
                <div class="step">
                    <div class="step-n done"><i class="fa-solid fa-check"></i></div>
                    <div>
                        <b>${escapeDataHtml(op.type)}</b>
                        <small>${escapeDataHtml(op.details)} · <i>${escapeDataHtml(op.time)}</i></small>
                    </div>
                </div>
            `;
        });
        html += `</div>`;
    }
    container.innerHTML = html;
}

function resetCleaning() {
    if (!AppState.originalDataset) return;
    AppState.dataset = JSON.parse(JSON.stringify(AppState.originalDataset));
    AppState.columns = AppState.originalColumns ? [...AppState.originalColumns] : Object.keys(AppState.dataset[0] || {});
    AppState.types = detectTypes(AppState.columns, AppState.dataset);
    AppState.opsLog = [];
    AppState.workingDataset = AppState.dataset;
    AppState.workingColumns = [...AppState.columns];
    const cleanedToggle = document.getElementById('useCleanedToggle');
    if (cleanedToggle) cleanedToggle.checked = true;
    syncAllDatasetViews();
    showToast('Reset data back to original state');
}

function exportCleanedCSV() {
    if (!AppState.dataset || !AppState.dataset.length) {
        showToast('No data to export', 'fa-triangle-exclamation');
        return;
    }
    const cols = AppState.columns;
    let csv = cols.map(c => `"${c.replace(/"/g, '""')}"`).join(',') + '\n';
    AppState.dataset.forEach(r => {
        csv += cols.map(c => {
            const val = r[c];
            if (val === null || val === undefined) return '';
            return `"${String(val).replace(/"/g, '""')}"`;
        }).join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cleaned_${AppState.datasetName || 'dataset'}.csv`;
    link.click();
    showToast('Cleaned dataset exported as CSV');
}

function exportCleanedJSON() {
    if (!AppState.dataset || !AppState.dataset.length) {
        showToast('No data to export', 'fa-triangle-exclamation');
        return;
    }
    const jsonStr = JSON.stringify(AppState.dataset, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `cleaned_${AppState.datasetName || 'dataset'}.json`;
    link.click();
    showToast('Cleaned dataset exported as JSON');
}

// ============ FILE DROP ZONE INITIALIZER ============
function setupDropZone(dropId, inputId) {
    const dropZone = document.getElementById(dropId);
    const fileInput = document.getElementById(inputId);
    if (!dropZone || !fileInput) return;

    dropZone.addEventListener('click', (e) => {
        if (e.target !== fileInput) {
            fileInput.click();
        }
    });

    ['dragenter', 'dragover'].forEach(name => {
        dropZone.addEventListener(name, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.add('drag-active');
        });
    });

    ['dragleave', 'drop'].forEach(name => {
        dropZone.addEventListener(name, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropZone.classList.remove('drag-active');
        });
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const files = e.dataTransfer ? e.dataTransfer.files : null;
        if (files && files.length) {
            handleFileUpload({ target: { files: files } });
        }
    });
}

function initFileDropZone() {
    setupDropZone('fileDrop', 'fileInput');
    setupDropZone('dashFileDrop', 'dashFileInput');
}
