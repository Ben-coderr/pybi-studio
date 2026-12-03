/* ====================================================================
   PyBI Studio – Data Explorer Studio (explorer.js)
   Searchable Table, Column Profiling, Quality Scorecard,
   Column Inspector with Histograms, and Correlation Matrix Heatmap
   ==================================================================== */

let explorerCurrentPage = 1;
let explorerSearchQuery = '';
let explorerSortCol = null;
let explorerSortAsc = true;

function escapeExplorerHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getExplorerPageSize() {
    return typeof getPreviewRowLimit === 'function' ? getPreviewRowLimit() : 25;
}

function renderExplorer() {
    if (!AppState.dataset) return;

    // Render Preview with interactive search, pagination, sort
    renderExplorerPreview();

    // Render Column Profiles
    renderExplorerProfiles();

    // Render Quality Report
    renderExplorerQuality();

    // Render Column Inspector
    renderExplorerInspector();
}

// ============ TAB 1: PREVIEW ============
function renderExplorerPreview() {
    const container = document.getElementById('explorerPreview');
    if (!container || !AppState.dataset) return;

    let filtered = [...AppState.dataset];
    if (explorerSearchQuery.trim()) {
        const q = explorerSearchQuery.toLowerCase();
        filtered = filtered.filter(row => {
            return AppState.columns.some(col => String(row[col] ?? '').toLowerCase().includes(q));
        });
    }

    if (explorerSortCol) {
        filtered.sort((a, b) => {
            const va = a[explorerSortCol] ?? '';
            const vb = b[explorerSortCol] ?? '';
            if (typeof va === 'number' && typeof vb === 'number') {
                return explorerSortAsc ? va - vb : vb - va;
            }
            return explorerSortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
        });
    }

    const pageSize = getExplorerPageSize();
    const totalRows = filtered.length;
    const totalPages = Math.ceil(totalRows / pageSize) || 1;
    if (explorerCurrentPage > totalPages) explorerCurrentPage = totalPages;
    const startIdx = (explorerCurrentPage - 1) * pageSize;
    const pageRows = filtered.slice(startIdx, startIdx + pageSize);

    const activeEl = document.activeElement;
    const wasSearchFocused = activeEl && activeEl.id === 'explorerSearchInput';
    const selStart = wasSearchFocused ? activeEl.selectionStart : null;
    const selEnd = wasSearchFocused ? activeEl.selectionEnd : null;

    let html = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
            <div class="search-bar" style="max-width:320px;padding:6px 12px;">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input type="text" id="explorerSearchInput" placeholder="Filter rows in preview..." value="${escapeExplorerHtml(explorerSearchQuery)}" oninput="onExplorerSearch(this.value)">
            </div>
            <div style="font-size:13px;color:var(--muted);">
                Showing <b>${totalRows === 0 ? 0 : startIdx + 1} - ${Math.min(startIdx + pageSize, totalRows)}</b> of <b>${totalRows.toLocaleString()}</b> rows
                ${explorerSearchQuery ? `(filtered from ${AppState.dataset.length.toLocaleString()})` : ''}
            </div>
        </div>

        <div class="data-table-container">
            <table>
                <thead>
                    <tr>
                        ${AppState.columns.map(c => `
                            <th data-col="${escapeExplorerHtml(c)}" onclick="onExplorerSort(this.dataset.col)" style="cursor:pointer;" title="Click to sort by ${escapeExplorerHtml(c)}">
                                <div style="display:flex;align-items:center;gap:6px;">
                                    <span>${escapeExplorerHtml(c)}</span>
                                    ${explorerSortCol === c ? `<i class="fa-solid fa-arrow-${explorerSortAsc ? 'up' : 'down'}" style="color:var(--accent);font-size:10px;"></i>` : ''}
                                    <span class="profile-card-type ${escapeExplorerHtml(AppState.types[c] || 'categorical')}" style="font-size:9px;">${escapeExplorerHtml(AppState.types[c] || 'str')}</span>
                                </div>
                            </th>
                        `).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${pageRows.length ? pageRows.map(row => `
                        <tr>
                            ${AppState.columns.map(c => {
                                let v = row[c];
                                if (v === null || v === undefined || v === '') return '<td><span style="color:var(--red);opacity:.7;font-style:italic;">null</span></td>';
                                if (typeof v === 'number') return `<td>${v.toLocaleString(undefined, { maximumFractionDigits: typeof getDecimalPlaces === 'function' ? getDecimalPlaces() : 2 })}</td>`;
                                return `<td>${escapeExplorerHtml(v)}</td>`;
                            }).join('')}
                        </tr>
                    `).join('') : `<tr><td colspan="${Math.max(1, AppState.columns.length)}" style="text-align:center;color:var(--muted);padding:24px;">No matching rows found</td></tr>`}
                </tbody>
            </table>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
            <div style="font-size:12px;color:var(--muted);">Page ${explorerCurrentPage} of ${totalPages}</div>
            <div style="display:flex;gap:6px;">
                <button class="btn-sm" onclick="setExplorerPage(${explorerCurrentPage - 1})" ${explorerCurrentPage <= 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-left"></i> Previous</button>
                <button class="btn-sm" onclick="setExplorerPage(${explorerCurrentPage + 1})" ${explorerCurrentPage >= totalPages ? 'disabled' : ''}>Next <i class="fa-solid fa-chevron-right"></i></button>
            </div>
        </div>
    `;

    container.innerHTML = html;
    if (wasSearchFocused) {
        const inp = document.getElementById('explorerSearchInput');
        if (inp) {
            inp.focus();
            if (selStart !== null && selEnd !== null) {
                try { inp.setSelectionRange(selStart, selEnd); } catch (_) {}
            }
        }
    }
}

function onExplorerSearch(val) {
    explorerSearchQuery = val;
    explorerCurrentPage = 1;
    renderExplorerPreview();
}

function onExplorerSort(col) {
    if (explorerSortCol === col) {
        explorerSortAsc = !explorerSortAsc;
    } else {
        explorerSortCol = col;
        explorerSortAsc = true;
    }
    renderExplorerPreview();
}

function setExplorerPage(p) {
    explorerCurrentPage = p;
    renderExplorerPreview();
}

// ============ TAB 2: COLUMN PROFILE ============
function fmtStatNum(v, digits = 2) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return Number(v).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function getExplorerColumnStats(col) {
    if (typeof computeColumnStats === 'function') {
        return computeColumnStats(col);
    }
    const data = AppState.dataset || [];
    const type = AppState.types[col] || 'categorical';
    const vals = data.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== '');
    const missing = data.length - vals.length;
    const pct = data.length ? ((missing / data.length) * 100).toFixed(1) : '0.0';
    const freqs = {};
    vals.forEach(v => freqs[v] = (freqs[v] || 0) + 1);
    const sortedFreq = Object.entries(freqs).sort((a, b) => b[1] - a[1]);
    let min = null, max = null, q1 = null, q3 = null, iqr = null, range = null, sum = null, mean = null, median = null, variance = null, std = null, skewness = null, zerosCount = 0, negativesCount = 0;
    if (type === 'numeric') {
        const nums = vals.map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
        const n = nums.length;
        if (n) {
            min = nums[0]; max = nums[n - 1]; range = max - min;
            sum = nums.reduce((a, b) => a + b, 0); mean = sum / n;
            const mid = Math.floor(n / 2);
            median = n % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
            q1 = nums[Math.floor((n - 1) * 0.25)]; q3 = nums[Math.floor((n - 1) * 0.75)]; iqr = q3 - q1;
            variance = nums.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
            std = Math.sqrt(variance);
            skewness = std > 0 ? (nums.reduce((acc, v) => acc + Math.pow((v - mean) / std, 3), 0) / n) : 0;
            zerosCount = nums.filter(v => v === 0).length;
            negativesCount = nums.filter(v => v < 0).length;
        }
    }
    return {
        column: col, type, totalRows: data.length, validCount: vals.length, missing, pct,
        unique: sortedFreq.length, min, q1, median, mean, q3, max, iqr, range, sum, variance, std, skewness,
        zerosCount, negativesCount,
        mode: sortedFreq[0]?.[0] ?? '—', modeFreq: sortedFreq[0]?.[1] ?? 0,
        modePct: vals.length && sortedFreq[0] ? ((sortedFreq[0][1] / vals.length) * 100).toFixed(1) : '0.0',
        leastCommon: sortedFreq.length > 1 ? sortedFreq[sortedFreq.length - 1][0] : null,
        leastCount: sortedFreq.length > 1 ? sortedFreq[sortedFreq.length - 1][1] : 0
    };
}

function renderExplorerProfiles() {
    const container = document.getElementById('explorerProfile');
    if (!container || !AppState.dataset) return;

    let html = '<div class="profile-grid">';
    AppState.columns.forEach(col => {
        const s = getExplorerColumnStats(col);
        let statsHtml = '';
        if (s.type === 'numeric' && s.min !== null) {
            statsHtml = `
                <div class="profile-stat"><span>Min</span><b>${fmtStatNum(s.min)}</b></div>
                <div class="profile-stat"><span>25% (Q1)</span><b>${fmtStatNum(s.q1)}</b></div>
                <div class="profile-stat"><span>Median</span><b>${fmtStatNum(s.median)}</b></div>
                <div class="profile-stat"><span>Mean</span><b>${fmtStatNum(s.mean)}</b></div>
                <div class="profile-stat"><span>75% (Q3)</span><b>${fmtStatNum(s.q3)}</b></div>
                <div class="profile-stat"><span>Max</span><b>${fmtStatNum(s.max)}</b></div>
                <div class="profile-stat"><span>Std Dev</span><b>${fmtStatNum(s.std)}</b></div>
                <div class="profile-stat"><span>IQR</span><b>${fmtStatNum(s.iqr)}</b></div>
                <div class="profile-stat"><span>Sum</span><b>${fmtStatNum(s.sum)}</b></div>
            `;
        } else if (s.validCount > 0) {
            statsHtml = `
                <div class="profile-stat"><span>Top category</span><b>${s.mode}</b></div>
                <div class="profile-stat"><span>Top count</span><b>${s.modeFreq} (${s.modePct}%)</b></div>
                ${s.leastCommon !== null ? `<div class="profile-stat"><span>Least common</span><b>${s.leastCommon} (${s.leastCount})</b></div>` : ''}
            `;
        }

        html += `
            <div class="profile-card">
                <div class="profile-card-title">
                    <span title="${escapeExplorerHtml(col)}">${escapeExplorerHtml(col)}</span>
                    <span class="profile-card-type ${escapeExplorerHtml(s.type)}">${escapeExplorerHtml(s.type)}</span>
                </div>
                <div class="profile-stat"><span>Valid / Missing</span><b style="${s.missing > 0 ? 'color:var(--orange);' : ''}">${s.validCount.toLocaleString()} / ${s.missing} (${s.pct}%)</b></div>
                <div class="profile-stat"><span>Unique</span><b>${s.unique.toLocaleString()}</b></div>
                ${statsHtml}
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;
}

// ============ TAB 3: QUALITY REPORT ============
function renderExplorerQuality() {
    const container = document.getElementById('explorerQuality');
    if (!container || !AppState.dataset) return;

    const data = AppState.dataset;
    const cols = AppState.columns;
    const totalCells = data.length * cols.length;

    let missing = 0;
    data.forEach(r => cols.forEach(c => { if (r[c] === null || r[c] === undefined || r[c] === '') missing++; }));
    const completePct = totalCells > 0 ? (((totalCells - missing) / totalCells) * 100).toFixed(1) : 100;

    const seen = new Set();
    let dupes = 0;
    data.forEach(r => { const k = JSON.stringify(r); if (seen.has(k)) dupes++; seen.add(k); });

    // Clean columns vs problematic columns
    const cleanCols = cols.filter(c => data.every(r => r[c] !== null && r[c] !== undefined && r[c] !== ''));
    const problemCols = cols.filter(c => !cleanCols.includes(c));
    const numCols = cols.filter(c => AppState.types[c] === 'numeric');

    let html = `
        <div class="kpi-row" style="margin-bottom:24px;">
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Completeness</span><span class="kpi-icon"><i class="fa-solid fa-shield-heart"></i></span></div>
                <div class="kpi-value ${completePct >= 95 ? 'text-good' : completePct >= 80 ? 'text-warn' : 'text-bad'}">${completePct}%</div>
                <div class="quality-meter"><div class="quality-bar"><div class="quality-bar-fill ${completePct >= 95 ? 'good' : completePct >= 80 ? 'warn' : 'bad'}" style="width:${completePct}%"></div></div></div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Clean Columns</span><span class="kpi-icon"><i class="fa-solid fa-circle-check"></i></span></div>
                <div class="kpi-value">${cleanCols.length} / ${cols.length}</div>
                <div class="kpi-sub">${problemCols.length === 0 ? '100% complete fields' : `${problemCols.length} column(s) with missing values`}</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Duplicate Rows</span><span class="kpi-icon"><i class="fa-solid fa-clone"></i></span></div>
                <div class="kpi-value ${dupes > 0 ? 'text-warn' : ''}">${dupes.toLocaleString()}</div>
                <div class="kpi-sub">${((dupes/(data.length||1))*100).toFixed(1)}% of rows</div>
            </div>
            <div class="kpi-card">
                <div class="kpi-top"><span class="kpi-label">Memory Footprint</span><span class="kpi-icon"><i class="fa-solid fa-hard-drive"></i></span></div>
                <div class="kpi-value">~${Math.round((JSON.stringify(data).length) / 1024)} KB</div>
                <div class="kpi-sub">In-memory JSON</div>
            </div>
        </div>

        <div class="card" style="margin-top:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
                <h3 style="margin-bottom:0;"><i class="fa-solid fa-square-root-variable" style="color:var(--accent);"></i> Descriptive Statistics Summary</h3>
                <span class="pill" style="margin:0;">${cols.length} columns</span>
            </div>
            <p class="text-muted" style="margin-bottom:14px;">Count, missingness, uniqueness, Min, Q1, Median, Mean, Q3, Max, Std Dev, IQR, and Skewness across all fields.</p>
            <div class="table-responsive" style="max-height:380px;">
                <table>
                    <thead>
                        <tr>
                            <th>Column</th>
                            <th>Type</th>
                            <th>Count</th>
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
                            <th>Skew</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${cols.map(c => {
                            const s = getExplorerColumnStats(c);
                            return `
                                <tr>
                                    <td><b>${c}</b></td>
                                    <td><span class="profile-card-type ${s.type}" style="font-size:9px;">${s.type}</span></td>
                                    <td>${s.validCount.toLocaleString()}</td>
                                    <td style="${s.missing > 0 ? 'color:var(--orange);font-weight:600;' : ''}">${s.missing.toLocaleString()} (${s.pct}%)</td>
                                    <td>${s.unique.toLocaleString()}</td>
                                    <td>${fmtStatNum(s.min, 3)}</td>
                                    <td>${fmtStatNum(s.q1, 3)}</td>
                                    <td>${fmtStatNum(s.median, 3)}</td>
                                    <td>${fmtStatNum(s.mean, 3)}</td>
                                    <td>${fmtStatNum(s.q3, 3)}</td>
                                    <td>${fmtStatNum(s.max, 3)}</td>
                                    <td>${fmtStatNum(s.std, 3)}</td>
                                    <td>${fmtStatNum(s.iqr, 3)}</td>
                                    <td>${fmtStatNum(s.skewness, 2)}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>

        <div class="card" style="margin-top:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
                <h3 style="margin-bottom:0;"><i class="fa-solid fa-diagram-project" style="color:var(--accent);"></i> Correlation Matrix Heatmap</h3>
                <span class="pill" style="margin:0;">${numCols.length} numeric variable${numCols.length === 1 ? '' : 's'}</span>
            </div>
            <p class="text-muted" style="margin-bottom:14px;">Pearson correlation r (-1 to +1) between numeric variables. Scroll horizontally to inspect all columns.</p>
            <div id="correlationHeatmapContainer" class="table-responsive corr-matrix-wrap"></div>
        </div>
    `;

    container.innerHTML = html;
    renderCorrelationHeatmap();
}

function renderCorrelationHeatmap() {
    const container = document.getElementById('correlationHeatmapContainer');
    if (!container || !AppState.dataset) return;

    const numCols = AppState.columns.filter(c => AppState.types[c] === 'numeric');
    if (numCols.length < 2) {
        container.innerHTML = '<p class="text-muted">Need at least 2 numeric columns to compute correlations.</p>';
        return;
    }

    let html = '<table class="corr-matrix-table"><thead><tr><th>Variable</th>';
    numCols.forEach(c => html += `<th title="${c}">${c}</th>`);
    html += '</tr></thead><tbody>';

    numCols.forEach(c1 => {
        html += `<tr><td title="${c1}">${c1}</td>`;
        numCols.forEach(c2 => {
            const r = c1 === c2 ? 1.0 : computePearson(c1, c2);
            const absR = Math.abs(r);
            let bg;
            if (c1 === c2) {
                bg = 'rgba(109,140,255,0.4)';
            } else if (r > 0) {
                bg = `rgba(53,201,139,${(absR * 0.6).toFixed(2)})`;
            } else {
                bg = `rgba(251,113,133,${(absR * 0.6).toFixed(2)})`;
            }
            html += `<td style="background:${bg};font-weight:600;" title="${c1} vs ${c2}: r = ${r.toFixed(4)}">${r.toFixed(2)}</td>`;
        });
        html += '</tr>';
    });
    html += '</tbody></table>';
    container.innerHTML = html;
}

function computePearson(col1, col2) {
    const pairs = [];
    AppState.dataset.forEach(r => {
        const v1 = parseFloat(r[col1]);
        const v2 = parseFloat(r[col2]);
        if (!isNaN(v1) && !isNaN(v2)) pairs.push([v1, v2]);
    });
    const n = pairs.length;
    if (n < 2) return 0;
    let s1 = 0, s2 = 0, s1sq = 0, s2sq = 0, pSum = 0;
    for (const [x, y] of pairs) {
        s1 += x; s2 += y;
        s1sq += x * x; s2sq += y * y;
        pSum += x * y;
    }
    const num = pSum - (s1 * s2 / n);
    const den = Math.sqrt((s1sq - (s1 * s1 / n)) * (s2sq - (s2 * s2 / n)));
    return den === 0 ? 0 : num / den;
}

// ============ TAB 4: COLUMN INSPECTOR ============
function renderExplorerInspector() {
    const container = document.getElementById('explorerColumn');
    if (!container || !AppState.dataset) return;

    let html = `
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px;">
            <label style="font-weight:600;">Select Column:</label>
            <select id="inspectorColSelect" class="form-select" style="max-width:280px;" onchange="inspectColumn(this.value)">
                ${AppState.columns.map(c => `<option value="${escapeExplorerHtml(c)}">${escapeExplorerHtml(c)} (${escapeExplorerHtml(AppState.types[c] || 'str')})</option>`).join('')}
            </select>
        </div>
        <div id="inspectorContent"></div>
    `;
    container.innerHTML = html;
    if (AppState.columns.length) {
        inspectColumn(AppState.columns[0]);
    }
}

function inspectColumn(col) {
    const container = document.getElementById('inspectorContent');
    if (!container || !AppState.dataset) return;

    const type = AppState.types[col] || 'categorical';
    const vals = AppState.dataset.map(r => r[col]).filter(v => v !== null && v !== undefined && v !== '');

    let html = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(320px, 1fr));gap:20px;">
            <div class="card">
                <h3><i class="fa-solid fa-chart-column"></i> Distribution Chart</h3>
                <div style="height:320px;position:relative;margin-top:10px;">
                    <canvas id="inspectorChart"></canvas>
                </div>
            </div>
            <div class="card">
                <h3><i class="fa-solid fa-list-check"></i> Statistics & Distribution Summary</h3>
                <div id="inspectorStatsTable" style="margin-top:14px;"></div>
            </div>
        </div>
    `;
    container.innerHTML = html;

    if (type === 'numeric') {
        const s = getExplorerColumnStats(col);
        const nums = vals.map(Number).filter(n => !isNaN(n)).sort((a,b) => a-b);
        if (nums.length) {
            document.getElementById('inspectorStatsTable').innerHTML = `
                <div class="summary-row"><span class="summary-label">Count (Valid / Missing)</span><span class="summary-value">${s.validCount.toLocaleString()} / ${s.missing.toLocaleString()} (${s.pct}%)</span></div>
                <div class="summary-row"><span class="summary-label">Unique Values</span><span class="summary-value">${s.unique.toLocaleString()}</span></div>
                <div class="summary-row"><span class="summary-label">Sum</span><span class="summary-value">${fmtStatNum(s.sum, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Mean</span><span class="summary-value">${fmtStatNum(s.mean, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Std Dev</span><span class="summary-value">${fmtStatNum(s.std, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Variance</span><span class="summary-value">${fmtStatNum(s.variance, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Min</span><span class="summary-value">${fmtStatNum(s.min, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">25% (Q1)</span><span class="summary-value">${fmtStatNum(s.q1, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">50% (Median)</span><span class="summary-value">${fmtStatNum(s.median, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">75% (Q3)</span><span class="summary-value">${fmtStatNum(s.q3, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Max</span><span class="summary-value">${fmtStatNum(s.max, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Range (Max - Min)</span><span class="summary-value">${fmtStatNum(s.range, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Interquartile Range (IQR)</span><span class="summary-value">${fmtStatNum(s.iqr, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Skewness</span><span class="summary-value">${fmtStatNum(s.skewness, 3)}</span></div>
                <div class="summary-row"><span class="summary-label">Zeros / Negatives</span><span class="summary-value">${s.zerosCount.toLocaleString()} / ${s.negativesCount.toLocaleString()}</span></div>
            `;

            // Draw Histogram
            const bins = 10;
            const step = (s.max - s.min) / bins || 1;
            const counts = Array(bins).fill(0);
            const labels = [];
            for (let b = 0; b < bins; b++) {
                labels.push(`${(s.min + b * step).toFixed(1)}`);
            }
            nums.forEach(n => {
                let idx = Math.floor((n - s.min) / step);
                if (idx >= bins) idx = bins - 1;
                counts[idx]++;
            });
            renderChart('inspectorChart', 'bar', labels, counts, `${col} Frequency Histogram`);
        }
    } else {
        // Categorical
        const s = getExplorerColumnStats(col);
        const freqs = {};
        vals.forEach(v => freqs[v] = (freqs[v] || 0) + 1);
        const sorted = Object.entries(freqs).sort((a,b) => b[1] - a[1]);
        const top10 = sorted.slice(0, 10);

        document.getElementById('inspectorStatsTable').innerHTML = `
            <div class="summary-row"><span class="summary-label">Distinct Categories</span><span class="summary-value">${sorted.length.toLocaleString()}</span></div>
            <div class="summary-row"><span class="summary-label">Total Valid Values</span><span class="summary-value">${vals.length.toLocaleString()}</span></div>
            <div class="summary-row"><span class="summary-label">Missing Values</span><span class="summary-value">${s.missing.toLocaleString()} (${s.pct}%)</span></div>
            <div class="summary-row"><span class="summary-label">Top Category (Mode)</span><span class="summary-value">${s.mode} (${s.modePct}%)</span></div>
            ${s.leastCommon !== null ? `<div class="summary-row"><span class="summary-label">Least Common</span><span class="summary-value">${s.leastCommon} (${s.leastCount})</span></div>` : ''}
            <h4 style="margin:14px 0 8px;">Top Categories:</h4>
            ${top10.map(([cat, c]) => `
                <div class="summary-row">
                    <span class="summary-label">${cat}</span>
                    <span class="summary-value">${c} (${((c/vals.length)*100).toFixed(1)}%)</span>
                </div>
            `).join('')}
        `;

        renderChart('inspectorChart', 'bar', top10.map(t => t[0]), top10.map(t => t[1]), `${col} Top Categories`);
    }
}
