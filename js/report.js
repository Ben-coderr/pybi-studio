/* ====================================================================
   PyBI Studio – Report Builder Studio (report.js)
   Multi-chart reports, full ML model reporting, reordering, duplicate,
   delete, JSON save, standalone HTML export, and PDF export
   ==================================================================== */

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function shouldIncludeModelInReport() {
    const toggle = document.getElementById('reportIncludeModelToggle');
    return toggle ? toggle.checked : true;
}

function hasModelInfo() {
    const ml = AppState.ml;
    return !!(ml && (ml.trained || ml.comparison || ml.clustering));
}

function getRankedFeatureImportances(model) {
    if (!model || !model.featureImportances) return { list: [], total: 0 };
    const rawFeatures = model.featureImportances.features || model.predictors || [];
    const rawValues = model.featureImportances.values || [];
    const pairs = rawFeatures.map((f, i) => ({
        feature: f,
        val: typeof rawValues[i] === 'number' ? Math.abs(rawValues[i]) : 0
    })).sort((a, b) => b.val - a.val);
    const total = pairs.reduce((s, p) => s + p.val, 0);
    return {
        list: pairs.map(p => ({
            ...p,
            share: total > 0 ? (p.val / total) * 100 : 0
        })),
        total
    };
}

function computeDatasetSummary() {
    const data = AppState.dataset;
    const cols = AppState.columns || [];
    if (!data || !data.length || !cols.length) return null;
    const totalCells = data.length * cols.length;
    let missingCells = 0;
    data.forEach(r => cols.forEach(c => {
        if (r[c] === null || r[c] === undefined || r[c] === '') missingCells++;
    }));
    const completenessPct = totalCells > 0 ? (((totalCells - missingCells) / totalCells) * 100).toFixed(1) : '100.0';
    return {
        name: AppState.datasetName || 'Workspace Data',
        rows: data.length,
        cols: cols.length,
        missingCells,
        completenessPct
    };
}

function computeReportKPIs() {
    if (!AppState.kpis || !AppState.kpis.length) return [];
    const rows = typeof getFilteredData === 'function' ? getFilteredData() : (AppState.dataset || []);
    const decimals = AppState.settings?.decimals ?? 2;

    return AppState.kpis.map(kpi => {
        let value = '—';
        if (rows.length) {
            if (kpi.column === '(rows)') {
                value = rows.length.toLocaleString();
            } else {
                const nums = rows.map(r => r[kpi.column]).filter(v => typeof v === 'number' && !isNaN(v));
                if (nums.length) {
                    let raw = 0;
                    if (kpi.op === 'sum') raw = nums.reduce((a, b) => a + b, 0);
                    else if (kpi.op === 'mean') raw = nums.reduce((a, b) => a + b, 0) / nums.length;
                    else if (kpi.op === 'min') raw = Math.min(...nums);
                    else if (kpi.op === 'max') raw = Math.max(...nums);
                    else if (kpi.op === 'count') raw = nums.length;
                    else if (kpi.op === 'median') {
                        const s = [...nums].sort((a, b) => a - b);
                        const m = Math.floor(s.length / 2);
                        raw = s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
                    } else if (kpi.op === 'std') {
                        const meanVal = nums.reduce((a, b) => a + b, 0) / nums.length;
                        const variance = nums.reduce((acc, v) => acc + Math.pow(v - meanVal, 2), 0) / nums.length;
                        raw = Math.sqrt(variance);
                    }
                    value = raw.toLocaleString(undefined, { maximumFractionDigits: decimals });
                }
            }
        }
        return {
            label: kpi.label,
            op: kpi.op,
            column: kpi.column,
            value
        };
    });
}

function renderReportPage() {
    const list = document.getElementById('reportChartsList');
    if (!list) return;

    if (!AppState.charts.length) {
        list.innerHTML = `
            <div class="empty-state">
                <i class="fa-solid fa-file-lines"></i>
                <p>No custom charts in the report yet.</p>
                <div style="margin-top:14px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                    <button class="btn-primary" onclick="generateStarterCharts()"><i class="fa-solid fa-wand-magic-sparkles"></i> Generate Starter Charts</button>
                    <button class="btn-secondary" onclick="navigateTo('visualization')"><i class="fa-solid fa-plus"></i> Build a Chart</button>
                </div>
            </div>
        `;
    } else {
        list.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(380px, 1fr));gap:20px;">
                ${AppState.charts.map((c, i) => `
                    <div class="card" style="position:relative;border:1px solid var(--line);margin-bottom:0;">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;">
                            <input type="text" class="form-input" value="${escapeHtml(c.title)}" style="font-weight:700;font-size:14px;background:transparent;border:1px solid transparent;padding:4px 6px;" onchange="updateReportChartTitle(${i}, this.value)">
                            <div style="display:flex;gap:4px;flex-shrink:0;">
                                <button class="btn-sm" title="Move Up" onclick="moveReportChart(${i}, -1)" ${i === 0 ? 'disabled' : ''}><i class="fa-solid fa-arrow-up"></i></button>
                                <button class="btn-sm" title="Move Down" onclick="moveReportChart(${i}, 1)" ${i === AppState.charts.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-arrow-down"></i></button>
                                <button class="btn-sm" title="Duplicate" onclick="duplicateReportChart(${i})"><i class="fa-solid fa-copy"></i></button>
                                <button class="btn-sm" title="Delete" style="color:var(--red);" onclick="deleteReportChart(${i})"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                        <div style="height:260px;position:relative;">
                            <canvas id="reportChartCanvas_${i}"></canvas>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:11px;color:var(--muted);">
                            <span>Type: <b>${escapeHtml(c.type)}</b> · ${escapeHtml(c.agg || 'val')} of ${escapeHtml(c.y)} by ${escapeHtml(c.x)}</span>
                            <span>${c.labels?.length || 0} categories</span>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    renderReportModelSection();

    requestAnimationFrame(() => {
        AppState.charts.forEach((c, i) => {
            renderChart(`reportChartCanvas_${i}`, c.type, c.labels, c.values, '', c.extraOptions || {});
        });
        if (shouldIncludeModelInReport()) {
            renderReportModelCharts();
        }
    });
}

function buildTrainedModelSectionHtml(trained, prefix = 'report') {
    const feat = getRankedFeatureImportances(trained);
    const topFeatures = feat.list.slice(0, 12);
    const guide = trained.guide || {};
    const splitPct = Math.round((trained.split || 0.2) * 100);
    const splitSummary = trained.splitInfo
        ? `${trained.splitInfo.trainSize.toLocaleString()} train / ${trained.splitInfo.testSize.toLocaleString()} test (${splitPct}%)`
        : `${splitPct}% test split`;

    const featCanvasId = `${prefix}ModelFeatChart`;
    const actualCanvasId = `${prefix}ModelActualChart`;

    const trainMetricEntries = trained.trainMetrics ? Object.entries(trained.trainMetrics) : [];

    return `
        <div class="card" style="border:1px solid var(--line);margin-top:16px;">
            <div class="report-section-header">
                <div>
                    <h3 style="margin-bottom:4px;"><i class="fa-solid fa-brain"></i> ML Model Information — ${escapeHtml(trained.algorithm)}</h3>
                    <div class="text-muted" style="font-size:12px;">
                        Task: <b>${escapeHtml((trained.task || '').toUpperCase())}</b> ·
                        Target: <b>${escapeHtml(trained.target)}</b> ·
                        Split: <b>${escapeHtml(splitSummary)}</b> ·
                        Seed: <b>${trained.seed ?? 42}</b>
                    </div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    ${guide.badge ? `<span class="guide-badge">${escapeHtml(guide.badge)}</span>` : ''}
                    ${trained.positiveClass ? `<span class="pill" style="margin:0;">Positive class: ${escapeHtml(trained.positiveClass)}</span>` : ''}
                </div>
            </div>

            <div style="margin-bottom:16px;">
                <div style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;margin-bottom:6px;">
                    Predictors Used (${(trained.predictors || []).length})
                </div>
                <div>
                    ${(trained.predictors || []).map(p => `<span class="chip">${escapeHtml(p)}</span>`).join('')}
                </div>
            </div>

            <div class="ml-metric-grid">
                ${Object.entries(trained.metrics || {}).map(([k, v]) => `
                    <div class="ml-metric-card">
                        <div class="metric-name">Test ${escapeHtml(k)}</div>
                        <div class="metric-value" style="color:${k === 'R2' || k === 'Accuracy' ? 'var(--accent)' : 'var(--text)'};">
                            ${typeof v === 'number' ? v.toFixed(4).replace(/\.?0+$/, m => m.startsWith('.') ? '' : m) : escapeHtml(v)}
                        </div>
                    </div>
                `).join('')}
                ${trainMetricEntries.map(([k, v]) => `
                    <div class="ml-metric-card">
                        <div class="metric-name">Train ${escapeHtml(k)}</div>
                        <div class="metric-value" style="color:var(--green);">
                            ${typeof v === 'number' ? v.toFixed(4).replace(/\.?0+$/, m => m.startsWith('.') ? '' : m) : escapeHtml(v)}
                        </div>
                    </div>
                `).join('')}
            </div>

            ${guide.overview ? `
                <div class="report-two-col" style="margin-bottom:16px;">
                    <div class="guide-block">
                        <strong><i class="fa-solid fa-microchip"></i> How This Model Works</strong>
                        ${escapeHtml(guide.overview)}
                    </div>
                    <div class="guide-block guide-importance">
                        <strong><i class="fa-solid fa-star"></i> Why This Model Is Important</strong>
                        ${escapeHtml(guide.importance)}
                    </div>
                </div>
                <div class="guide-block" style="margin-bottom:16px;">
                    <strong><i class="fa-solid fa-ranking-star"></i> Feature Importance Method &amp; Guidance</strong>
                    ${escapeHtml(guide.featureImportanceRole)}<br>
                    <b>Best for:</b> ${escapeHtml(guide.bestFor)}<br>
                    <b>Watch out:</b> ${escapeHtml(guide.watchOut)}
                </div>
            ` : ''}

            <div class="report-two-col" style="margin-bottom:16px;">
                <div class="card" style="padding:16px;margin-bottom:0;">
                    <div class="guide-card-title" style="margin-bottom:10px;"><i class="fa-solid fa-ranking-star"></i> Feature Importance</div>
                    ${topFeatures.length && feat.total > 0
                        ? `<div style="height:240px;position:relative;"><canvas id="${featCanvasId}"></canvas></div>`
                        : `<p class="text-muted">Kernel/probabilistic models (SVR/SVC/Naive Bayes) do not expose linear feature weights; see evaluation metrics and diagnostics.</p>`}
                </div>
                <div class="card" style="padding:16px;margin-bottom:0;">
                    <div class="guide-card-title" style="margin-bottom:10px;">
                        <i class="fa-solid fa-crosshairs"></i> ${trained.task === 'regression' ? 'Actual vs Predicted' : 'Confusion Matrix'}
                    </div>
                    ${trained.task === 'regression'
                        ? `<div style="height:240px;position:relative;"><canvas id="${actualCanvasId}"></canvas></div>`
                        : renderConfusionMatrixHtml(trained.confusionMatrix, trained.classLabels)}
                </div>
            </div>

            ${topFeatures.length && feat.total > 0 ? `
                <div class="card" style="padding:16px;margin-bottom:16px;">
                    <div class="guide-card-title" style="margin-bottom:10px;"><i class="fa-solid fa-list-ol"></i> Ranked Feature Importance Breakdown</div>
                    <div class="table-responsive">
                        <table>
                            <thead><tr><th>Rank</th><th>Predictor Feature</th><th>Weight / Importance</th><th>Relative Share</th></tr></thead>
                            <tbody>
                                ${topFeatures.map((p, idx) => `
                                    <tr>
                                        <td><span class="product-rank ${idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : 'other'}">${idx + 1}</span></td>
                                        <td><b>${escapeHtml(p.feature)}</b></td>
                                        <td>${p.val.toFixed(4)}</td>
                                        <td>
                                            <div style="display:flex;align-items:center;gap:8px;">
                                                <div class="quality-bar" style="max-width:160px;"><div class="quality-bar-fill good" style="width:${Math.min(100, p.share).toFixed(1)}%;"></div></div>
                                                <span>${p.share.toFixed(1)}%</span>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            ` : ''}

            ${trained.testSamples && trained.testSamples.length ? `
                <div class="card" style="padding:16px;margin-bottom:0;">
                    <div class="guide-card-title" style="margin-bottom:10px;"><i class="fa-solid fa-list-check"></i> Held-Out Test Predictions Preview (${Math.min(15, trained.testSamples.length)} of ${trained.testSamples.length} samples)</div>
                    <div class="table-responsive" style="max-height:260px;">
                        <table>
                            <thead><tr><th>#</th><th>Actual (${escapeHtml(trained.target)})</th><th>Predicted</th><th>Error / Residual</th></tr></thead>
                            <tbody>
                                ${trained.testSamples.slice(0, 15).map((s, idx) => `
                                    <tr>
                                        <td>${idx + 1}</td>
                                        <td><b>${escapeHtml(s.actual)}</b></td>
                                        <td style="color:var(--accent);">${escapeHtml(s.predicted)}</td>
                                        <td>${s.error !== null && s.error !== undefined ? escapeHtml(s.error) : '—'}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            ` : ''}
        </div>
    `;
}

function renderConfusionMatrixHtml(cm, classLabels) {
    if (!cm || !cm.length) {
        return '<p class="text-muted">Confusion matrix not available.</p>';
    }
    const labels = Array.isArray(classLabels) && classLabels.length === cm.length
        ? classLabels
        : cm.map((_, i) => `Class ${i}`);
    return `
        <div class="table-responsive">
            <table style="text-align:center;">
                <thead>
                    <tr>
                        <th>Actual \\ Pred</th>
                        ${labels.map(lbl => `<th>${escapeHtml(lbl)}</th>`).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${cm.map((row, r) => `
                        <tr>
                            <td style="font-weight:700;">${escapeHtml(labels[r])}</td>
                            ${row.map((val, c) => `
                                <td style="background:${r === c ? 'rgba(53,201,139,0.25)' : 'rgba(251,113,133,0.18)'};font-weight:700;">
                                    ${val}
                                </td>
                            `).join('')}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

function buildComparisonSectionHtml(comparison) {
    const task = comparison.task || 'regression';
    return `
        <div class="card" style="border:1px solid var(--line);margin-top:16px;">
            <div class="report-section-header">
                <div>
                    <h3 style="margin-bottom:4px;"><i class="fa-solid fa-scale-balanced"></i> Model Comparison Benchmark</h3>
                    <div class="text-muted" style="font-size:12px;">
                        Task: <b>${escapeHtml(task.toUpperCase())}</b>
                        ${comparison.target ? ` · Target: <b>${escapeHtml(comparison.target)}</b>` : ''}
                        ${comparison.predictors?.length ? ` · ${comparison.predictors.length} predictors` : ''}
                    </div>
                </div>
            </div>
            <div class="table-responsive">
                <table>
                    <thead>
                        <tr>
                            <th>Rank</th>
                            <th>Algorithm</th>
                            ${task === 'regression'
                                ? '<th>R² Score</th><th>MAE</th><th>RMSE</th>'
                                : '<th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1 Score</th>'}
                            <th>Latency</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${(comparison.models || []).map((m, i) => `
                            <tr>
                                <td><span class="product-rank ${i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : 'other'}">${i + 1}</span></td>
                                <td><b>${escapeHtml(m.name)}</b></td>
                                ${task === 'regression' ? `
                                    <td style="font-weight:700;color:${i === 0 ? 'var(--green)' : 'var(--text)'};">${m.R2 !== undefined ? Number(m.R2).toFixed(3) : '—'}</td>
                                    <td>${m.MAE !== undefined ? Number(m.MAE).toFixed(2) : '—'}</td>
                                    <td>${m.RMSE !== undefined ? Number(m.RMSE).toFixed(2) : '—'}</td>
                                ` : `
                                    <td style="font-weight:700;color:${i === 0 ? 'var(--green)' : 'var(--text)'};">${m.Accuracy !== undefined ? (Number(m.Accuracy) * 100).toFixed(1) + '%' : '—'}</td>
                                    <td>${m.Precision !== undefined ? (Number(m.Precision) * 100).toFixed(1) + '%' : '—'}</td>
                                    <td>${m.Recall !== undefined ? (Number(m.Recall) * 100).toFixed(1) + '%' : '—'}</td>
                                    <td>${m.F1 !== undefined ? (Number(m.F1) * 100).toFixed(1) + '%' : '—'}</td>
                                `}
                                <td style="color:var(--muted);">${m.trainingTimeMs || 15} ms</td>
                                <td><span class="status-badge ${i === 0 ? 'completed' : 'pending'}">${i === 0 ? 'Recommended' : 'Competitive'}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

function buildClusteringSectionHtml(clustering, prefix = 'report') {
    const elbowId = `${prefix}ClusterElbowChart`;
    const scatterId = `${prefix}ClusterScatterChart`;
    return `
        <div class="card" style="border:1px solid var(--line);margin-top:16px;">
            <div class="report-section-header">
                <div>
                    <h3 style="margin-bottom:4px;"><i class="fa-solid fa-cubes-stacked"></i> Unsupervised Clustering Summary (K-Means + PCA)</h3>
                    <div class="text-muted" style="font-size:12px;">
                        Features (${(clustering.features || []).length}): ${(clustering.features || []).map(f => `<b>${escapeHtml(f)}</b>`).join(', ') || 'Numeric features'}
                    </div>
                </div>
            </div>
            <div class="kpi-row" style="margin-bottom:16px;">
                <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Clusters (K)</span></div><div class="kpi-value">${clustering.k}</div></div>
                <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Inertia (SSE)</span></div><div class="kpi-value">${clustering.inertia?.toLocaleString() ?? '—'}</div></div>
                <div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Cluster Sizes</span></div><div class="kpi-value" style="font-size:16px;">${(clustering.clusterSizes || []).join(' · ')}</div></div>
            </div>
            <div class="report-two-col">
                <div class="card" style="padding:16px;margin-bottom:0;">
                    <div class="guide-card-title" style="margin-bottom:10px;"><i class="fa-solid fa-chart-line"></i> Elbow Scan (Optimal K)</div>
                    <div style="height:240px;position:relative;"><canvas id="${elbowId}"></canvas></div>
                </div>
                <div class="card" style="padding:16px;margin-bottom:0;">
                    <div class="guide-card-title" style="margin-bottom:10px;"><i class="fa-solid fa-circle-dot"></i> 2D PCA Cluster Projection</div>
                    <div style="height:240px;position:relative;"><canvas id="${scatterId}"></canvas></div>
                </div>
            </div>
        </div>
    `;
}

function renderReportModelSection() {
    const container = document.getElementById('reportModelSection');
    if (!container) return;

    if (!shouldIncludeModelInReport()) {
        container.innerHTML = `
            <div class="explain" style="margin:0;">
                <i class="fa-solid fa-eye-slash"></i> Machine Learning model information is currently hidden from the report. Enable <b>Include ML Model Info</b> above to include it.
            </div>
        `;
        return;
    }

    if (!hasModelInfo()) {
        container.innerHTML = `
            <div class="card" style="border:1px dashed var(--line);margin-bottom:0;text-align:center;">
                <i class="fa-solid fa-brain fa-2x" style="color:var(--accent);opacity:0.7;margin-bottom:10px;"></i>
                <h3 style="justify-content:center;margin-bottom:6px;">No Machine Learning Model Information Yet</h3>
                <p class="text-muted" style="margin-bottom:14px;">Train a model, compare algorithms, or run K-Means clustering in Machine Learning Studio to automatically include all model metrics, feature importances, and predictions in your report and PDF/HTML exports.</p>
                <button class="btn-secondary" onclick="navigateTo('ml')"><i class="fa-solid fa-brain"></i> Go to Machine Learning Studio</button>
            </div>
        `;
        return;
    }

    let html = '';
    if (AppState.ml.trained) {
        html += buildTrainedModelSectionHtml(AppState.ml.trained, 'report');
    }
    if (AppState.ml.comparison) {
        html += buildComparisonSectionHtml(AppState.ml.comparison);
    }
    if (AppState.ml.clustering) {
        html += buildClusteringSectionHtml(AppState.ml.clustering, 'report');
    }
    container.innerHTML = html;
}

function renderReportModelCharts() {
    const ml = AppState.ml;
    if (!ml) return;

    if (ml.trained) {
        const feat = getRankedFeatureImportances(ml.trained);
        const topFeatures = feat.list.slice(0, 8);
        if (topFeatures.length && feat.total > 0 && document.getElementById('reportModelFeatChart')) {
            renderChart(
                'reportModelFeatChart',
                'horizontalBar',
                topFeatures.map(p => p.feature),
                topFeatures.map(p => Number(p.val.toFixed(4))),
                ''
            );
        }

        if (ml.trained.task === 'regression' && document.getElementById('reportModelActualChart')) {
            const samples = ml.trained.testSamples || [];
            renderChart(
                'reportModelActualChart',
                'regressionScatter',
                samples.map(s => s.actual),
                samples.map(s => s.predicted),
                'Actual (X) vs Predicted (Y)',
                { points: samples.map(s => ({ x: Number(s.actual) || 0, y: Number(s.predicted) || 0 })) }
            );
        }
    }

    if (ml.clustering) {
        if (ml.clustering.elbow && document.getElementById('reportClusterElbowChart')) {
            renderChart(
                'reportClusterElbowChart',
                'line',
                ml.clustering.elbow.map(e => `K=${e.k}`),
                ml.clustering.elbow.map(e => e.inertia),
                'Inertia vs Number of Clusters'
            );
        }
        const scatterCanvas = document.getElementById('reportClusterScatterChart');
        if (ml.clustering.projectedPoints && scatterCanvas) {
            const existing = Chart.getChart(scatterCanvas);
            if (existing) existing.destroy();
            const theme = typeof getChartThemeTokens === 'function'
                ? getChartThemeTokens()
                : { gridMain: 'rgba(37,51,74,0.4)', muted: '#9aa8bf', palette: CHART_PALETTE };
            const datasets = Array.from({ length: ml.clustering.k }, (_, cIdx) => ({
                label: `Cluster ${cIdx + 1}`,
                data: ml.clustering.projectedPoints.filter(p => p.cluster === cIdx).map(p => ({ x: p.x, y: p.y })),
                backgroundColor: theme.palette[cIdx % theme.palette.length],
                pointRadius: 5
            }));
            chartInstances['reportClusterScatterChart'] = new Chart(scatterCanvas.getContext('2d'), {
                type: 'scatter',
                data: { datasets },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { labels: { color: theme.muted, font: { family: 'Inter', size: 11 } } }
                    },
                    scales: {
                        x: { grid: { color: theme.gridMain }, ticks: { color: theme.muted } },
                        y: { grid: { color: theme.gridMain }, ticks: { color: theme.muted } }
                    }
                }
            });
        }
    }
}

function addReportChart() {
    navigateTo('visualization');
    showToast('Search and configure any of the 30 chart types, then click "Add to report"');
}

function updateReportChartTitle(idx, newTitle) {
    if (AppState.charts[idx]) {
        AppState.charts[idx].title = newTitle;
    }
}

function moveReportChart(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= AppState.charts.length) return;
    const temp = AppState.charts[idx];
    AppState.charts[idx] = AppState.charts[target];
    AppState.charts[target] = temp;
    renderReportPage();
}

function duplicateReportChart(idx) {
    const clone = JSON.parse(JSON.stringify(AppState.charts[idx]));
    clone.id = 'chart_' + Date.now();
    clone.title += ' (Copy)';
    AppState.charts.splice(idx + 1, 0, clone);
    updateDatasetCard();
    renderReportPage();
    showToast('Chart duplicated');
}

function deleteReportChart(idx) {
    AppState.charts.splice(idx, 1);
    updateDatasetCard();
    renderReportPage();
    showToast('Chart removed from report');
}

function generateStarterCharts() {
    if (!AppState.dataset) {
        showToast('Please load a dataset first', 'fa-triangle-exclamation');
        return;
    }

    const nums = AppState.columns.filter(c => AppState.types[c] === 'numeric');
    const cats = AppState.columns.filter(c => AppState.types[c] === 'categorical');

    if (!cats.length || !nums.length) {
        showToast('Need at least 1 category and 1 numeric column', 'fa-triangle-exclamation');
        return;
    }

    AppState.charts = [];

    const agg1 = aggregateData(AppState.dataset, cats[0], nums[0], 'sum');
    AppState.charts.push({
        id: 'starter_1',
        type: 'bar',
        x: cats[0],
        y: nums[0],
        agg: 'sum',
        title: `Total ${nums[0]} by ${cats[0]}`,
        labels: agg1.labels,
        values: agg1.values
    });

    if (cats.length > 1) {
        const agg2 = aggregateData(AppState.dataset, cats[1], nums[0], 'sum');
        AppState.charts.push({
            id: 'starter_2',
            type: 'doughnut',
            x: cats[1],
            y: nums[0],
            agg: 'sum',
            title: `${nums[0]} Distribution by ${cats[1]}`,
            labels: agg2.labels,
            values: agg2.values
        });
    }

    if (nums.length > 1) {
        const agg3 = aggregateData(AppState.dataset, cats[0], nums[1], 'mean');
        AppState.charts.push({
            id: 'starter_3',
            type: 'line',
            x: cats[0],
            y: nums[1],
            agg: 'mean',
            title: `Average ${nums[1]} by ${cats[0]}`,
            labels: agg3.labels,
            values: agg3.values
        });
    }

    updateDatasetCard();
    renderReportPage();
    showToast(`Generated ${AppState.charts.length} starter charts`);
}

function exportReportJSON() {
    const includeModel = shouldIncludeModelInReport();
    if (!AppState.charts.length && !(includeModel && hasModelInfo())) {
        showToast('Add a chart or train an ML model before saving JSON', 'fa-triangle-exclamation');
        return;
    }

    const config = {
        title: document.getElementById('reportTitle')?.value || 'PyBI Studio Report',
        datasetName: AppState.datasetName,
        datasetSummary: computeDatasetSummary(),
        generatedAt: new Date().toISOString(),
        kpis: computeReportKPIs(),
        charts: AppState.charts,
        modelInfo: includeModel ? AppState.ml : null
    };
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `report_${AppState.datasetName || 'pybi'}.json`;
    a.click();
    showToast('Report configuration & model info exported as JSON');
}

function exportReportHTML() {
    const includeModel = shouldIncludeModelInReport();
    if (!AppState.charts.length && !(includeModel && hasModelInfo())) {
        showToast('Add at least one chart or train an ML model before exporting', 'fa-triangle-exclamation');
        return;
    }

    const title = document.getElementById('reportTitle')?.value || 'PyBI Studio Report';
    const summary = computeDatasetSummary();
    const kpiItems = computeReportKPIs();
    const chartConfigs = AppState.charts.map(c => ({
        type: c.type,
        title: c.title,
        labels: c.labels,
        values: c.values,
        extraOptions: c.extraOptions || {}
    }));

    const mlState = includeModel ? AppState.ml : null;
    let modelSectionHtml = '';
    if (mlState) {
        if (mlState.trained) modelSectionHtml += buildTrainedModelSectionHtml(mlState.trained, 'export');
        if (mlState.comparison) modelSectionHtml += buildComparisonSectionHtml(mlState.comparison);
        if (mlState.clustering) modelSectionHtml += buildClusteringSectionHtml(mlState.clustering, 'export');
    }

    const kpiHtml = kpiItems.length ? `
        <div class="kpi-row">
            ${kpiItems.map(k => `
                <div class="kpi-card">
                    <div class="kpi-label">${escapeHtml(k.label)}</div>
                    <div class="kpi-value">${escapeHtml(k.value)}</div>
                    <div class="kpi-sub">${escapeHtml(k.op.toUpperCase())}(${escapeHtml(k.column)})</div>
                </div>
            `).join('')}
        </div>
    ` : '';

    const theme = typeof getChartThemeTokens === 'function'
        ? getChartThemeTokens()
        : { panel: '#131e31', line: '#25334a', text: '#edf3ff', muted: '#9aa8bf', accent: '#2dd4bf', palette: CHART_PALETTE };
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
    const bgColor = (cs ? cs.getPropertyValue('--bg').trim() : '') || '#090e1b';
    const panel2Color = (cs ? cs.getPropertyValue('--panel2').trim() : '') || '#18243a';

    const rendererScript = [
        'const chartInstances = {};',
        `const BASE_CHART_PALETTE = ${JSON.stringify(typeof BASE_CHART_PALETTE !== 'undefined' ? BASE_CHART_PALETTE : CHART_PALETTE)};`,
        `let CHART_PALETTE = ${JSON.stringify(theme.palette)};`,
        getChartThemeTokens.toString(),
        getChartColors.toString(),
        getChartColorsAlpha.toString(),
        hexAlpha.toString(),
        defaultGridScales.toString(),
        renderChart.toString()
    ].join('\n');

    const exportTrained = mlState?.trained || null;
    const exportFeat = exportTrained ? getRankedFeatureImportances(exportTrained) : { list: [], total: 0 };
    const exportTopFeat = exportFeat.list.slice(0, 8);
    const exportClustering = mlState?.clustering || null;

    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
    <style>
        :root { --bg:${bgColor}; --panel:${theme.panel}; --panel2:${panel2Color}; --line:${theme.line}; --text:${theme.text}; --muted:${theme.muted}; --accent:${theme.accent}; --green:#35c98b; --orange:#f5ad55; --red:#fb7185; }
        * { box-sizing: border-box; }
        body { font-family: 'Inter', sans-serif; font-variant-numeric: tabular-nums; background: var(--bg); color: var(--text); padding: 30px; margin: 0; }
        .header { display:flex; align-items:center; gap:14px; margin-bottom: 24px; border-bottom: 1px solid var(--line); padding-bottom: 18px; }
        .header-mark { width:44px; height:44px; border-radius:12px; background:var(--panel); border:1px solid var(--line); display:grid; place-items:center; flex-shrink:0; }
        .title { font-size: 24px; font-weight: 800; margin-bottom: 4px; }
        .meta { color: var(--muted); font-size: 13px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 20px; margin-bottom: 20px; }
        .card { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 20px; margin-bottom: 16px; }
        .card h3 { font-size: 16px; margin: 0 0 12px; color: var(--text); }
        .card-title { font-size: 15px; font-weight: 700; margin-bottom: 14px; color: var(--accent); }
        .chart-container { height: 280px; position: relative; }
        .kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px; }
        .kpi-card, .ml-metric-card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 14px; }
        .kpi-label, .metric-name { font-size: 11px; color: var(--muted); margin-bottom: 4px; }
        .kpi-value, .metric-value { font-size: 22px; font-weight: 800; }
        .kpi-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
        .ml-metric-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 16px; }
        .report-section-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding-bottom:10px; border-bottom:1px solid var(--line); margin-bottom:14px; }
        .report-two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
        .guide-block { background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 12px; font-size: 12.5px; line-height: 1.55; color: var(--muted); }
        .guide-block strong { display:block; font-size:11px; text-transform:uppercase; color:var(--text); margin-bottom:4px; }
        .guide-importance { border-left: 3px solid var(--green); }
        .guide-badge { font-size:11px; font-weight:700; padding:3px 10px; border-radius:14px; background:rgba(109,140,255,0.18); color:var(--accent); }
        .chip { display:inline-block; background:rgba(109,140,255,0.14); color:var(--accent); padding:4px 10px; border-radius:6px; font-size:11px; font-weight:600; margin:2px 4px 2px 0; }
        .pill { display:inline-block; background:rgba(109,140,255,0.2); color:var(--accent); padding:4px 10px; border-radius:20px; font-size:11px; }
        .table-responsive { overflow-x: auto; }
        table { width:100%; border-collapse:collapse; font-size:12.5px; text-align:left; }
        th, td { padding:9px 10px; border-bottom:1px solid rgba(148,163,184,0.18); }
        th { color:var(--muted); font-size:11px; text-transform:uppercase; }
        .quality-bar { flex:1; height:8px; background:rgba(148,163,184,0.18); border-radius:4px; overflow:hidden; }
        .quality-bar-fill { height:100%; background:var(--green); border-radius:4px; }
        .product-rank { display:inline-grid; place-items:center; width:24px; height:24px; border-radius:6px; background:var(--panel2); font-weight:700; font-size:11px; }
        .status-badge { display:inline-block; padding:3px 8px; border-radius:12px; font-size:11px; font-weight:600; background:rgba(53,201,139,0.15); color:var(--green); }
        .guide-card-title { font-size:14px; font-weight:700; color:var(--text); }
        .text-muted { color:var(--muted); }
    </style>
</head>
<body>
    <div class="header">
        <div class="header-mark">
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
                <rect x="3" y="17" width="5.5" height="11" rx="1.5" fill="var(--text)"/>
                <rect x="11" y="11" width="5.5" height="17" rx="1.5" fill="var(--text)"/>
                <path d="M19.5 19.5 L23 23.5 L29.5 7.5" stroke="var(--accent)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
        </div>
        <div>
            <div class="title">${escapeHtml(title)}</div>
            <div class="meta">
                Dataset: ${escapeHtml(summary ? `${summary.name} (${summary.rows.toLocaleString()} rows · ${summary.cols} columns · ${summary.completenessPct}% complete)` : (AppState.datasetName || 'Workspace Data'))}
                · Generated on ${escapeHtml(new Date().toLocaleString())} · Powered by PyBI Studio
            </div>
        </div>
    </div>
    ${kpiHtml}
    ${chartConfigs.length ? `
        <div class="grid">
            ${chartConfigs.map((c, i) => `
                <div class="card">
                    <div class="card-title">${escapeHtml(c.title)}</div>
                    <div class="chart-container"><canvas id="exportCanvas_${i}"></canvas></div>
                </div>
            `).join('')}
        </div>
    ` : ''}
    ${modelSectionHtml}
    <script>
        ${rendererScript}
        const configs = ${JSON.stringify(chartConfigs)};
        configs.forEach((cfg, idx) => {
            renderChart('exportCanvas_' + idx, cfg.type, cfg.labels, cfg.values, '', cfg.extraOptions || {});
        });
        const exportTopFeat = ${JSON.stringify(exportTopFeat)};
        if (exportTopFeat.length && document.getElementById('exportModelFeatChart')) {
            renderChart('exportModelFeatChart', 'horizontalBar', exportTopFeat.map(p => p.feature), exportTopFeat.map(p => Number(p.val.toFixed(4))), '');
        }
        const exportTrained = ${JSON.stringify(exportTrained ? { task: exportTrained.task, testSamples: exportTrained.testSamples || [] } : null)};
        if (exportTrained && exportTrained.task === 'regression' && document.getElementById('exportModelActualChart')) {
            renderChart('exportModelActualChart', 'regressionScatter', exportTrained.testSamples.map(s => s.actual), exportTrained.testSamples.map(s => s.predicted), 'Actual (X) vs Predicted (Y)', { points: exportTrained.testSamples.map(s => ({ x: Number(s.actual) || 0, y: Number(s.predicted) || 0 })) });
        }
        const exportClustering = ${JSON.stringify(exportClustering ? { k: exportClustering.k, elbow: exportClustering.elbow || null, projectedPoints: exportClustering.projectedPoints || null } : null)};
        if (exportClustering && exportClustering.elbow && document.getElementById('exportClusterElbowChart')) {
            renderChart('exportClusterElbowChart', 'line', exportClustering.elbow.map(e => 'K=' + e.k), exportClustering.elbow.map(e => e.inertia), 'Inertia vs Number of Clusters');
        }
        if (exportClustering && exportClustering.projectedPoints && document.getElementById('exportClusterScatterChart')) {
            const scCtx = document.getElementById('exportClusterScatterChart').getContext('2d');
            const datasets = Array.from({ length: exportClustering.k }, (_, cIdx) => ({
                label: 'Cluster ' + (cIdx + 1),
                data: exportClustering.projectedPoints.filter(p => p.cluster === cIdx).map(p => ({ x: p.x, y: p.y })),
                backgroundColor: CHART_PALETTE[cIdx % CHART_PALETTE.length],
                pointRadius: 5
            }));
            new Chart(scCtx, {
                type: 'scatter',
                data: { datasets },
                options: { responsive: true, maintainAspectRatio: false, scales: { x: { grid: { color: 'rgba(37,51,74,0.4)' }, ticks: { color: '#9aa8bf' } }, y: { grid: { color: 'rgba(37,51,74,0.4)' }, ticks: { color: '#9aa8bf' } } } }
            });
        }
    </script>
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `report_${Date.now()}.html`;
    a.click();
    showToast('Standalone interactive HTML report exported!');
}

function compositeCanvasToDataUrl(canvasId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !canvas.width || !canvas.height) return null;

    if (typeof chartInstances !== 'undefined' && chartInstances[canvasId]) {
        try {
            chartInstances[canvasId].update('none');
        } catch (_) {}
    }

    const off = document.createElement('canvas');
    off.width = canvas.width;
    off.height = canvas.height;
    const ctx = off.getContext('2d');
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
    ctx.fillStyle = (cs ? cs.getPropertyValue('--panel').trim() : '') || '#131e31';
    ctx.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(canvas, 0, 0);
    return {
        dataUrl: off.toDataURL('image/png', 1.0),
        ratio: off.height / off.width
    };
}

function exportReportPDF() {
    const includeModel = shouldIncludeModelInReport();
    if (!AppState.charts.length && !(includeModel && hasModelInfo())) {
        showToast('Add at least one chart or train an ML model before exporting PDF', 'fa-triangle-exclamation');
        return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
        exportReportPrintFallback(includeModel);
        return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 14;
    const contentW = pageW - margin * 2;
    const state = { y: margin };

    const title = document.getElementById('reportTitle')?.value || 'PyBI Studio Report';
    const summary = computeDatasetSummary();
    const kpiItems = computeReportKPIs();
    const brandName = AppState.settings?.brandName || 'PyBI Studio';

    function ensureSpace(h) {
        if (state.y + h > pageH - 16) {
            doc.addPage();
            state.y = margin;
        }
    }

    function drawSectionHeader(label) {
        ensureSpace(14);
        doc.setFillColor(109, 140, 255);
        doc.rect(margin, state.y, 2.5, 6.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(15, 23, 42);
        doc.text(label, margin + 5, state.y + 5);
        state.y += 10;
    }

    function drawTextBlock(heading, text) {
        if (!text) return;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        const lines = doc.splitTextToSize(String(text), contentW - 6);
        const blockH = 7 + lines.length * 4.3 + 4;
        ensureSpace(blockH);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, state.y, contentW, blockH, 2, 2, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(75, 95, 226);
        doc.text(heading, margin + 3, state.y + 5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(51, 65, 85);
        doc.text(lines, margin + 3, state.y + 10);
        state.y += blockH + 3;
    }

    function drawPdfTable(headers, rows, colWidths) {
        if (!rows.length) return;
        const rowH = 6.5;
        const headerH = 7.5;

        function renderHeader() {
            ensureSpace(headerH + rowH);
            doc.setFillColor(19, 30, 49);
            doc.rect(margin, state.y, contentW, headerH, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(237, 243, 255);
            let x = margin + 2;
            headers.forEach((h, i) => {
                doc.text(String(h).slice(0, 32), x, state.y + 5);
                x += colWidths[i];
            });
            state.y += headerH;
        }

        renderHeader();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);

        rows.forEach((row, rIdx) => {
            if (state.y + rowH > pageH - 16) {
                doc.addPage();
                state.y = margin;
                renderHeader();
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8.5);
            }
            if (rIdx % 2 === 0) {
                doc.setFillColor(248, 250, 252);
                doc.rect(margin, state.y, contentW, rowH, 'F');
            }
            doc.setDrawColor(226, 232, 240);
            doc.line(margin, state.y + rowH, margin + contentW, state.y + rowH);
            doc.setTextColor(15, 23, 42);
            let x = margin + 2;
            row.forEach((cell, i) => {
                const maxChars = Math.max(6, Math.floor(colWidths[i] / 1.9));
                const txt = String(cell ?? '—');
                doc.text(txt.length > maxChars ? txt.slice(0, maxChars - 1) + '…' : txt, x, state.y + 4.5);
                x += colWidths[i];
            });
            state.y += rowH;
        });
        state.y += 5;
    }

    function drawChartImage(canvasId, caption) {
        const img = compositeCanvasToDataUrl(canvasId);
        if (!img) return;
        const boxW = contentW;
        const imgW = boxW - 6;
        const imgH = Math.min(72, imgW * img.ratio);
        const totalH = imgH + 14;
        ensureSpace(totalH);
        doc.setFillColor(19, 30, 49);
        doc.roundedRect(margin, state.y, boxW, totalH, 3, 3, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(237, 243, 255);
        doc.text(caption, margin + 4, state.y + 6);
        doc.addImage(img.dataUrl, 'PNG', margin + 3, state.y + 9, imgW, imgH);
        state.y += totalH + 5;
    }

    // ---- Header Banner ----
    doc.setFillColor(12, 20, 36);
    doc.roundedRect(margin, state.y, contentW, 24, 3, 3, 'F');
    // Draw PyBI Studio vector mark (two data bars + upward checkmark)
    doc.setFillColor(247, 245, 240);
    doc.roundedRect(margin + 4, state.y + 5.5, 13, 13, 2, 2, 'F');
    doc.setFillColor(28, 36, 48);
    doc.rect(margin + 5.6, state.y + 12.2, 2.2, 4.4, 'F');
    doc.rect(margin + 8.6, state.y + 9.8, 2.2, 6.8, 'F');
    doc.setDrawColor(15, 118, 110);
    doc.setLineWidth(1.1);
    doc.line(margin + 11.7, state.y + 13.0, margin + 13.2, state.y + 14.6);
    doc.line(margin + 13.2, state.y + 14.6, margin + 15.6, state.y + 8.6);
    doc.setLineWidth(0.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(45, 212, 191);
    doc.text(brandName.toUpperCase() + ' · ANALYTICS & ML REPORT', margin + 21, state.y + 6.5);
    doc.setFontSize(16);
    doc.setTextColor(237, 243, 255);
    doc.text(title.slice(0, 58), margin + 21, state.y + 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(154, 168, 191);
    const metaLine = summary
        ? `Dataset: ${summary.name} · ${summary.rows.toLocaleString()} rows × ${summary.cols} cols (${summary.completenessPct}% complete) · ${new Date().toLocaleString()}`
        : `Generated on ${new Date().toLocaleString()}`;
    doc.text(metaLine.slice(0, 95), margin + 21, state.y + 20.5);
    state.y += 30;

    // ---- KPIs ----
    if (kpiItems.length) {
        drawSectionHeader('Key Performance Indicators');
        const colW = contentW / Math.min(3, kpiItems.length);
        for (let i = 0; i < kpiItems.length; i += 3) {
            const slice = kpiItems.slice(i, i + 3);
            ensureSpace(20);
            slice.forEach((k, idx) => {
                const x = margin + idx * colW;
                doc.setFillColor(248, 250, 252);
                doc.setDrawColor(226, 232, 240);
                doc.roundedRect(x, state.y, colW - 3, 17, 2, 2, 'FD');
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.setTextColor(100, 116, 139);
                doc.text(k.label.slice(0, 28), x + 3, state.y + 5);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(12);
                doc.setTextColor(15, 23, 42);
                doc.text(String(k.value), x + 3, state.y + 11.5);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.5);
                doc.setTextColor(100, 116, 139);
                doc.text(`${k.op.toUpperCase()}(${k.column})`.slice(0, 30), x + 3, state.y + 15.2);
            });
            state.y += 20;
        }
    }

    // ---- Machine Learning Model Information ----
    if (includeModel && hasModelInfo()) {
        const ml = AppState.ml;
        if (ml.trained) {
            const m = ml.trained;
            drawSectionHeader(`Machine Learning Model — ${m.algorithm}`);
            const splitPct = Math.round((m.split || 0.2) * 100);
            const splitInfo = m.splitInfo
                ? `${m.splitInfo.trainSize} train / ${m.splitInfo.testSize} test (${splitPct}%)`
                : `${splitPct}% test`;

            drawTextBlock(
                'Configuration & Dataset Split',
                `Task: ${m.task.toUpperCase()} | Target: ${m.target} | Split: ${splitInfo} | Random Seed: ${m.seed ?? 42}` +
                (m.positiveClass ? ` | Positive Class: ${m.positiveClass}` : '') +
                `\nPredictors (${(m.predictors || []).length}): ${(m.predictors || []).join(', ')}`
            );

            // Metrics cards
            const metricPairs = [
                ...Object.entries(m.metrics || {}).map(([k, v]) => [`Test ${k}`, typeof v === 'number' ? v.toFixed(4).replace(/\.?0+$/, s => s.startsWith('.') ? '' : s) : String(v)]),
                ...Object.entries(m.trainMetrics || {}).map(([k, v]) => [`Train ${k}`, typeof v === 'number' ? v.toFixed(4).replace(/\.?0+$/, s => s.startsWith('.') ? '' : s) : String(v)])
            ];
            if (metricPairs.length) {
                const perRow = Math.min(4, metricPairs.length);
                const cardW = contentW / perRow;
                for (let i = 0; i < metricPairs.length; i += 4) {
                    const rowSlice = metricPairs.slice(i, i + 4);
                    ensureSpace(18);
                    rowSlice.forEach(([mk, mv], idx) => {
                        const x = margin + idx * cardW;
                        doc.setFillColor(241, 245, 249);
                        doc.setDrawColor(203, 213, 225);
                        doc.roundedRect(x, state.y, cardW - 2.5, 15, 2, 2, 'FD');
                        doc.setFont('helvetica', 'normal');
                        doc.setFontSize(8);
                        doc.setTextColor(71, 85, 105);
                        doc.text(mk, x + 3, state.y + 5);
                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(11.5);
                        doc.setTextColor(75, 95, 226);
                        doc.text(mv, x + 3, state.y + 11.5);
                    });
                    state.y += 18;
                }
            }

            if (m.guide) {
                drawTextBlock('How This Model Works', m.guide.overview);
                drawTextBlock('Why This Model Is Important', m.guide.importance);
                drawTextBlock(
                    'Feature Importance Method & Guidance',
                    `${m.guide.featureImportanceRole}\nBest for: ${m.guide.bestFor}\nWatch out: ${m.guide.watchOut}`
                );
            }

            const feat = getRankedFeatureImportances(m);
            if (feat.list.length && feat.total > 0) {
                drawChartImage('reportModelFeatChart', `${m.algorithm} — Feature Importance`);
                drawPdfTable(
                    ['Rank', 'Predictor Feature', 'Weight / Importance', 'Relative Share'],
                    feat.list.slice(0, 12).map((p, i) => [i + 1, p.feature, p.val.toFixed(4), `${p.share.toFixed(1)}%`]),
                    [16, 92, 40, 34]
                );
            }

            if (m.task === 'regression') {
                drawChartImage('reportModelActualChart', `${m.algorithm} — Actual vs Predicted`);
            } else if (m.confusionMatrix && m.confusionMatrix.length) {
                const labels = Array.isArray(m.classLabels) && m.classLabels.length === m.confusionMatrix.length
                    ? m.classLabels
                    : m.confusionMatrix.map((_, i) => `Class ${i}`);
                const cmCols = labels.length + 1;
                const wEach = contentW / cmCols;
                drawTextBlock('Confusion Matrix', 'Rows represent Actual classes; columns represent Predicted classes.');
                drawPdfTable(
                    ['Actual \\ Pred', ...labels],
                    m.confusionMatrix.map((row, rIdx) => [labels[rIdx], ...row]),
                    Array(cmCols).fill(wEach)
                );
            }

            if (m.testSamples && m.testSamples.length) {
                drawPdfTable(
                    ['#', `Actual (${m.target})`, 'Predicted', 'Error / Residual'],
                    m.testSamples.slice(0, 15).map((s, idx) => [
                        idx + 1,
                        s.actual,
                        s.predicted,
                        s.error !== null && s.error !== undefined ? s.error : '—'
                    ]),
                    [16, 62, 56, 48]
                );
            }
        }

        if (ml.comparison && ml.comparison.models?.length) {
            const cmp = ml.comparison;
            const isReg = cmp.task === 'regression';
            drawSectionHeader(`Model Comparison Benchmark (${cmp.task.toUpperCase()})`);
            if (isReg) {
                drawPdfTable(
                    ['Rank', 'Algorithm', 'R2', 'MAE', 'RMSE', 'Latency'],
                    cmp.models.map((m, i) => [
                        i + 1, m.name,
                        m.R2 !== undefined ? Number(m.R2).toFixed(3) : '—',
                        m.MAE !== undefined ? Number(m.MAE).toFixed(2) : '—',
                        m.RMSE !== undefined ? Number(m.RMSE).toFixed(2) : '—',
                        `${m.trainingTimeMs || 15} ms`
                    ]),
                    [14, 66, 26, 26, 26, 24]
                );
            } else {
                drawPdfTable(
                    ['Rank', 'Algorithm', 'Accuracy', 'Precision', 'Recall', 'F1'],
                    cmp.models.map((m, i) => [
                        i + 1, m.name,
                        m.Accuracy !== undefined ? `${(Number(m.Accuracy) * 100).toFixed(1)}%` : '—',
                        m.Precision !== undefined ? `${(Number(m.Precision) * 100).toFixed(1)}%` : '—',
                        m.Recall !== undefined ? `${(Number(m.Recall) * 100).toFixed(1)}%` : '—',
                        m.F1 !== undefined ? `${(Number(m.F1) * 100).toFixed(1)}%` : '—'
                    ]),
                    [14, 68, 25, 25, 25, 25]
                );
            }
        }

        if (ml.clustering) {
            const cl = ml.clustering;
            drawSectionHeader('K-Means Clustering & PCA Projection');
            drawTextBlock(
                'Clustering Summary',
                `Clusters (K): ${cl.k} | Inertia (SSE): ${cl.inertia?.toLocaleString() ?? '—'} | Cluster Sizes: ${(cl.clusterSizes || []).join(', ')}\nFeatures: ${(cl.features || []).join(', ')}`
            );
            drawChartImage('reportClusterElbowChart', 'Elbow Scan (Inertia vs K)');
            drawChartImage('reportClusterScatterChart', '2D PCA Cluster Projection');
        }
    }

    // ---- Report Charts ----
    if (AppState.charts.length) {
        drawSectionHeader(`Report Visualizations (${AppState.charts.length})`);
        AppState.charts.forEach((c, i) => {
            drawChartImage(
                `reportChartCanvas_${i}`,
                `${c.title}  (${c.type} · ${c.agg || 'val'} of ${c.y} by ${c.x})`
            );
        });
    }

    // ---- Page Footer Numbers ----
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`${brandName} · Report Export`, margin, pageH - 7);
        doc.text(`Page ${p} of ${totalPages}`, pageW - margin - 20, pageH - 7);
    }

    const safeName = (AppState.datasetName || 'pybi').replace(/[^a-zA-Z0-9_-]/g, '_');
    doc.save(`report_${safeName}.pdf`);
    showToast('PDF report exported!');
}

function exportReportPrintFallback(includeModel) {
    const title = document.getElementById('reportTitle')?.value || 'PyBI Studio Report';
    const summary = computeDatasetSummary();
    const chartImgs = AppState.charts.map((c, i) => ({
        title: c.title,
        meta: `${c.type} · ${c.agg || 'val'} of ${c.y} by ${c.x}`,
        img: compositeCanvasToDataUrl(`reportChartCanvas_${i}`)?.dataUrl || ''
    }));

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const modelPrintHtml = includeModel && hasModelInfo()
        ? (document.getElementById('reportModelSection')?.innerHTML || '')
        : '';

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
<title>${escapeHtml(title)}</title>
<style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; }
    h1 { font-size: 22px; margin-bottom: 4px; }
    .meta { color: #475569; font-size: 12px; margin-bottom: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; }
    .chart-box { margin-bottom: 18px; page-break-inside: avoid; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; }
    .chart-box img { width: 100%; max-height: 260px; object-fit: contain; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
</style>
</head>
<body>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">${escapeHtml(summary ? `${summary.name} · ${summary.rows} rows × ${summary.cols} cols` : 'Workspace Report')} · ${escapeHtml(new Date().toLocaleString())}</div>
    ${chartImgs.map(c => `<div class="chart-box"><h3>${escapeHtml(c.title)}</h3><div style="font-size:11px;color:#64748b;margin-bottom:6px;">${escapeHtml(c.meta)}</div>${c.img ? `<img src="${c.img}">` : ''}</div>`).join('')}
    <div>${modelPrintHtml}</div>
</body>
</html>`);
    doc.close();
    iframe.contentWindow.focus();
    setTimeout(() => {
        iframe.contentWindow.print();
        setTimeout(() => iframe.remove(), 1500);
    }, 300);
    showToast('Opened Print / Save as PDF dialog');
}
