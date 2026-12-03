/* ====================================================================
   PyBI Studio – Chart Rendering Engine (charts.js)
   Chart.js 4.4 wrapper supporting 30 distinct BI & statistical chart types
   ==================================================================== */

const chartInstances = {};

const BASE_CHART_PALETTE = [
    '#2bb3a1', '#5b7cfa', '#a855f7', '#d97706', '#e11d48',
    '#0ea5e9', '#10b981', '#8b5cf6', '#94a3b8', '#64748b'
];

let CHART_PALETTE = [...BASE_CHART_PALETTE];

function getChartThemeTokens() {
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
    const readVar = (name, fallback) => {
        const val = cs ? cs.getPropertyValue(name).trim() : '';
        return val || fallback;
    };
    const panel = readVar('--panel', '#131e31');
    const line = readVar('--line', '#25334a');
    const text = readVar('--text', '#edf3ff');
    const muted = readVar('--muted', '#9aa8bf');
    const accent = readVar('--accent', '#2dd4bf');

    CHART_PALETTE = [accent, ...BASE_CHART_PALETTE.filter(c => c.toLowerCase() !== accent.toLowerCase())];

    return {
        panel,
        line,
        text,
        muted,
        accent,
        gridMain: line.startsWith('#') ? hexAlpha(line, 0.55) : 'rgba(148,163,184,0.22)',
        gridSubtle: line.startsWith('#') ? hexAlpha(line, 0.35) : 'rgba(148,163,184,0.14)',
        palette: CHART_PALETTE
    };
}

function getChartColors(count) {
    getChartThemeTokens();
    const colors = [];
    for (let i = 0; i < count; i++) {
        colors.push(CHART_PALETTE[i % CHART_PALETTE.length]);
    }
    return colors;
}

function getChartColorsAlpha(count, alpha) {
    return getChartColors(count).map(hex => hexAlpha(hex, alpha));
}

function hexAlpha(hex, alpha) {
    if (!hex || !hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
        return `rgba(109,140,255,${alpha})`;
    }
    let h = hex;
    if (h.length === 4) {
        h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    }
    const r = parseInt(h.slice(1, 3), 16);
    const g = parseInt(h.slice(3, 5), 16);
    const b = parseInt(h.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function defaultGridScales(stackedX = false, stackedY = false) {
    const theme = getChartThemeTokens();
    return {
        x: {
            stacked: stackedX,
            grid: { color: theme.gridMain, drawBorder: false },
            ticks: { color: theme.muted, font: { family: 'Plus Jakarta Sans', size: 11 }, maxRotation: 45 }
        },
        y: {
            stacked: stackedY,
            grid: { color: theme.gridSubtle, drawBorder: false },
            ticks: {
                color: theme.muted,
                font: { family: 'Plus Jakarta Sans', size: 11 },
                callback: v => typeof v === 'number' ? v.toLocaleString() : v
            }
        }
    };
}

// ============ MAIN CHART RENDERER (30 CHART TYPES) ============
function renderChart(canvasId, type, labels, data, title, options = {}) {
    if (chartInstances[canvasId]) {
        chartInstances[canvasId].destroy();
        delete chartInstances[canvasId];
    }

    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const theme = getChartThemeTokens();
    const safeLabels = Array.isArray(labels) ? labels : [];
    const safeData = Array.isArray(data) ? data.map(v => (typeof v === 'number' && !isNaN(v) ? v : 0)) : [];
    const count = safeData.length;

    const secondaryData = Array.isArray(options.secondaryData) && options.secondaryData.length === count
        ? options.secondaryData
        : safeData.map((v, i, arr) => {
            const avg = arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
            return Number(((v * 0.45) + (avg * 0.55)).toFixed(2));
        });
    const secondaryLabel = options.secondaryLabel || 'Benchmark / Secondary';
    const primaryLabel = options.primaryLabel || title || 'Primary Value';

    const showLegendDefault = [
        'pie', 'doughnut', 'semiDoughnut', 'polarArea', 'radar',
        'groupedBar', 'stackedBar', 'percentStackedBar', 'multiLine',
        'stackedArea', 'bullet', 'pareto', 'combo', 'boxPlotSummary',
        'errorBarRange', 'regressionScatter', 'lollipop'
    ].includes(type);

    const config = {
        type: 'bar',
        data: {},
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 700, easing: 'easeOutQuart' },
            plugins: {
                legend: {
                    display: showLegendDefault,
                    position: 'bottom',
                    labels: {
                        color: theme.muted,
                        font: { family: 'Inter', size: 11 },
                        padding: 14,
                        usePointStyle: true,
                        pointStyleWidth: 10
                    }
                },
                title: {
                    display: !!title,
                    text: title,
                    color: theme.text,
                    font: { family: 'Inter', size: 14, weight: 700 },
                    padding: { bottom: 14 }
                },
                tooltip: {
                    backgroundColor: theme.panel,
                    borderColor: theme.line,
                    borderWidth: 1,
                    titleColor: theme.text,
                    bodyColor: theme.muted,
                    titleFont: { family: 'Inter', weight: 600 },
                    bodyFont: { family: 'Inter' },
                    cornerRadius: 8,
                    padding: 10,
                    displayColors: true
                }
            },
            scales: {}
        }
    };

    // 1-2 & Standard Bar / Line / Area / Stepped / Histogram / Frequency Polygon
    if (['bar', 'horizontalBar', 'line', 'area', 'steppedLine', 'histogram', 'frequencyPolygon'].includes(type)) {
        const isHorizontal = type === 'horizontalBar';
        const isStepped = type === 'steppedLine';
        const isArea = type === 'area' || type === 'frequencyPolygon';
        const isBarLike = type === 'bar' || isHorizontal || type === 'histogram';

        config.type = isBarLike ? 'bar' : 'line';
        config.data = {
            labels: safeLabels,
            datasets: [{
                label: primaryLabel,
                data: safeData,
                backgroundColor: isBarLike
                    ? getChartColorsAlpha(count, type === 'histogram' ? 0.82 : 0.75)
                    : hexAlpha(type === 'frequencyPolygon' ? CHART_PALETTE[1] : CHART_PALETTE[0], 0.2),
                borderColor: isBarLike
                    ? getChartColors(count)
                    : (type === 'frequencyPolygon' ? CHART_PALETTE[1] : CHART_PALETTE[0]),
                borderWidth: isBarLike ? 1 : 2.5,
                borderRadius: type === 'histogram' ? 2 : (isBarLike ? 4 : 0),
                barPercentage: type === 'histogram' ? 0.98 : 0.78,
                categoryPercentage: type === 'histogram' ? 0.98 : 0.82,
                fill: isArea,
                stepped: isStepped,
                tension: (isStepped || type === 'frequencyPolygon') ? 0 : 0.38,
                pointRadius: isBarLike ? 0 : (type === 'frequencyPolygon' ? 5 : 3.5),
                pointBackgroundColor: type === 'frequencyPolygon' ? CHART_PALETTE[1] : CHART_PALETTE[0],
                pointBorderColor: theme.panel,
                pointBorderWidth: 2,
                pointHoverRadius: 6
            }]
        };
        if (isHorizontal) config.options.indexAxis = 'y';
        config.options.scales = defaultGridScales(false, false);

    // 3. Grouped Bar
    } else if (type === 'groupedBar') {
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    label: primaryLabel,
                    data: safeData,
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.8),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1,
                    borderRadius: 5
                },
                {
                    label: secondaryLabel,
                    data: secondaryData,
                    backgroundColor: hexAlpha(CHART_PALETTE[1], 0.8),
                    borderColor: CHART_PALETTE[1],
                    borderWidth: 1,
                    borderRadius: 5
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);

    // 4. Stacked Bar
    } else if (type === 'stackedBar') {
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    label: primaryLabel,
                    data: safeData,
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.82),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1,
                    borderRadius: 4
                },
                {
                    label: secondaryLabel,
                    data: secondaryData,
                    backgroundColor: hexAlpha(CHART_PALETTE[2], 0.82),
                    borderColor: CHART_PALETTE[2],
                    borderWidth: 1,
                    borderRadius: 4
                }
            ]
        };
        config.options.scales = defaultGridScales(true, true);

    // 5. 100% Stacked Bar
    } else if (type === 'percentStackedBar') {
        const p1 = [], p2 = [];
        for (let i = 0; i < count; i++) {
            const a = Math.abs(safeData[i]);
            const b = Math.abs(secondaryData[i]);
            const tot = (a + b) || 1;
            p1.push(Number(((a / tot) * 100).toFixed(1)));
            p2.push(Number(((b / tot) * 100).toFixed(1)));
        }
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                { label: `${primaryLabel} (%)`, data: p1, backgroundColor: hexAlpha(CHART_PALETTE[0], 0.85), borderColor: CHART_PALETTE[0], borderWidth: 1 },
                { label: `${secondaryLabel} (%)`, data: p2, backgroundColor: hexAlpha(CHART_PALETTE[3], 0.85), borderColor: CHART_PALETTE[3], borderWidth: 1 }
            ]
        };
        config.options.scales = defaultGridScales(true, true);
        config.options.scales.y.max = 100;
        config.options.scales.y.ticks.callback = v => `${v}%`;

    // 6. Diverging Deviation Bar
    } else if (type === 'divergingBar') {
        const avg = count ? safeData.reduce((a, b) => a + b, 0) / count : 0;
        const devs = safeData.map(v => Number((v - avg).toFixed(2)));
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [{
                label: `Deviation from Mean (${avg.toFixed(1)})`,
                data: devs,
                backgroundColor: devs.map(d => d >= 0 ? hexAlpha('#35c98b', 0.8) : hexAlpha('#fb7185', 0.8)),
                borderColor: devs.map(d => d >= 0 ? '#35c98b' : '#fb7185'),
                borderWidth: 1,
                borderRadius: 5
            }]
        };
        config.options.indexAxis = 'y';
        config.options.scales = defaultGridScales(false, false);

    // 7. Lollipop Chart
    } else if (type === 'lollipop') {
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    type: 'line',
                    label: primaryLabel,
                    data: safeData,
                    showLine: false,
                    pointRadius: 8,
                    pointHoverRadius: 10,
                    pointBackgroundColor: getChartColors(count),
                    pointBorderColor: '#ffffff',
                    pointBorderWidth: 2,
                    order: 1
                },
                {
                    type: 'bar',
                    label: 'Stem',
                    data: safeData,
                    barThickness: 3,
                    backgroundColor: 'rgba(154,168,191,0.55)',
                    borderRadius: 2,
                    order: 2
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);

    // 8. Bullet KPI Chart
    } else if (type === 'bullet') {
        const maxVal = Math.max(...safeData, 1);
        const targets = safeData.map((v, i) => Number((Math.max(v, secondaryData[i] || v * 1.1) * 1.05).toFixed(2)));
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    label: 'Actual Value',
                    data: safeData,
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.9),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1,
                    barPercentage: 0.45,
                    grouped: false,
                    order: 1
                },
                {
                    label: 'Target Benchmark',
                    data: targets,
                    backgroundColor: 'rgba(154,168,191,0.18)',
                    borderColor: 'rgba(245,173,85,0.75)',
                    borderWidth: 1.5,
                    barPercentage: 0.85,
                    grouped: false,
                    order: 2
                }
            ]
        };
        const maxTarget = Math.max(...targets, maxVal, 1);
        config.options.indexAxis = 'y';
        config.options.scales = defaultGridScales(false, false);
        config.options.scales.x.suggestedMax = maxTarget * 1.08;

    // 9. Funnel Chart (centered symmetric floating bars)
    } else if (type === 'funnel') {
        const paired = safeLabels.map((l, i) => ({ l, v: Math.abs(safeData[i]) })).sort((a, b) => b.v - a.v);
        config.type = 'bar';
        config.data = {
            labels: paired.map(p => p.l),
            datasets: [{
                label: primaryLabel,
                data: paired.map(p => [-p.v / 2, p.v / 2]),
                backgroundColor: getChartColorsAlpha(paired.length, 0.85),
                borderColor: getChartColors(paired.length),
                borderWidth: 1.5,
                borderRadius: 6,
                barPercentage: 0.82
            }]
        };
        config.options.indexAxis = 'y';
        config.options.scales = {
            x: { display: false },
            y: { grid: { display: false }, ticks: { color: theme.text, font: { family: 'Inter', size: 11, weight: 600 } } }
        };
        config.options.plugins.tooltip.callbacks = {
            label: (ctx) => {
                const raw = ctx.raw;
                const val = Array.isArray(raw) ? Math.abs(raw[1] - raw[0]) : ctx.parsed.x;
                return `${ctx.label}: ${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
            }
        };

    // 10. Waterfall Chart
    } else if (type === 'waterfall') {
        let running = 0;
        const wfLabels = [...safeLabels, 'Total'];
        const wfData = [];
        const wfColors = [];
        const wfBorders = [];
        safeData.forEach(v => {
            const start = running;
            const end = running + v;
            wfData.push([Number(start.toFixed(2)), Number(end.toFixed(2))]);
            wfColors.push(v >= 0 ? hexAlpha('#35c98b', 0.8) : hexAlpha('#fb7185', 0.8));
            wfBorders.push(v >= 0 ? '#35c98b' : '#fb7185');
            running = end;
        });
        wfData.push([0, Number(running.toFixed(2))]);
        wfColors.push(hexAlpha('#6d8cff', 0.85));
        wfBorders.push('#6d8cff');

        config.type = 'bar';
        config.data = {
            labels: wfLabels,
            datasets: [{
                label: primaryLabel,
                data: wfData,
                backgroundColor: wfColors,
                borderColor: wfBorders,
                borderWidth: 1.5,
                borderRadius: 4
            }]
        };
        config.options.scales = defaultGridScales(false, false);
        config.options.plugins.tooltip.callbacks = {
            label: (ctx) => {
                const raw = ctx.raw;
                if (Array.isArray(raw)) {
                    const delta = raw[1] - raw[0];
                    return `Delta: ${delta.toLocaleString()} (Cumulative: ${raw[1].toLocaleString()})`;
                }
                return String(ctx.parsed.y);
            }
        };

    // 12. Multi-Series Line Chart
    } else if (type === 'multiLine') {
        config.type = 'line';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    label: primaryLabel,
                    data: safeData,
                    borderColor: CHART_PALETTE[0],
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.12),
                    borderWidth: 2.5,
                    tension: 0.35,
                    pointRadius: 3.5
                },
                {
                    label: secondaryLabel,
                    data: secondaryData,
                    borderColor: CHART_PALETTE[3],
                    backgroundColor: hexAlpha(CHART_PALETTE[3], 0.12),
                    borderWidth: 2.5,
                    borderDash: [5, 4],
                    tension: 0.35,
                    pointRadius: 3
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);

    // 14. Stacked Area Chart
    } else if (type === 'stackedArea') {
        config.type = 'line';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    label: primaryLabel,
                    data: safeData,
                    borderColor: CHART_PALETTE[0],
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.38),
                    fill: true,
                    tension: 0.35,
                    pointRadius: 2.5
                },
                {
                    label: secondaryLabel,
                    data: secondaryData,
                    borderColor: CHART_PALETTE[2],
                    backgroundColor: hexAlpha(CHART_PALETTE[2], 0.32),
                    fill: true,
                    tension: 0.35,
                    pointRadius: 2.5
                }
            ]
        };
        config.options.scales = defaultGridScales(false, true);

    // 16-19. Pie, Doughnut, Semi-Doughnut, Polar Area
    } else if (['pie', 'doughnut', 'semiDoughnut', 'polarArea'].includes(type)) {
        config.type = type === 'semiDoughnut' ? 'doughnut' : type;
        config.data = {
            labels: safeLabels,
            datasets: [{
                data: safeData.map(v => Math.abs(v)),
                backgroundColor: getChartColorsAlpha(count, 0.84),
                borderColor: theme.panel,
                borderWidth: 2,
                hoverOffset: 6
            }]
        };
        if (type === 'doughnut') {
            config.options.cutout = '62%';
        } else if (type === 'semiDoughnut') {
            config.options.cutout = '64%';
            config.options.rotation = -90;
            config.options.circumference = 180;
        } else if (type === 'polarArea') {
            config.options.scales = {
                r: {
                    grid: { color: theme.gridMain },
                    ticks: { color: theme.muted, backdropColor: 'transparent' }
                }
            };
        }

    // 20. Radar
    } else if (type === 'radar') {
        config.type = 'radar';
        config.data = {
            labels: safeLabels,
            datasets: [{
                label: primaryLabel,
                data: safeData,
                backgroundColor: hexAlpha(CHART_PALETTE[0], 0.24),
                borderColor: CHART_PALETTE[0],
                borderWidth: 2.5,
                pointBackgroundColor: CHART_PALETTE[0],
                pointRadius: 4
            }]
        };
        config.options.scales = {
            r: {
                angleLines: { color: theme.gridMain },
                grid: { color: theme.gridSubtle },
                pointLabels: { color: theme.muted, font: { family: 'Inter', size: 11 } },
                ticks: { color: theme.muted, backdropColor: 'transparent' }
            }
        };

    // 23. Cumulative Distribution (Ogive)
    } else if (type === 'cumulativeDistribution') {
        const total = safeData.reduce((a, b) => a + Math.abs(b), 0) || 1;
        let cum = 0;
        const cumPct = safeData.map(v => {
            cum += Math.abs(v);
            return Number(((cum / total) * 100).toFixed(1));
        });
        config.type = 'line';
        config.data = {
            labels: safeLabels,
            datasets: [{
                label: 'Cumulative %',
                data: cumPct,
                borderColor: CHART_PALETTE[3],
                backgroundColor: hexAlpha(CHART_PALETTE[3], 0.2),
                fill: true,
                tension: 0.25,
                borderWidth: 2.5,
                pointRadius: 4,
                pointBackgroundColor: CHART_PALETTE[3]
            }]
        };
        config.options.scales = defaultGridScales(false, false);
        config.options.scales.y.min = 0;
        config.options.scales.y.max = 100;
        config.options.scales.y.ticks.callback = v => `${v}%`;

    // 24. Box & Whisker Summary (IQR Box + Median/Min/Max)
    } else if (type === 'boxPlotSummary') {
        const stats = Array.isArray(options.groupStats) && options.groupStats.length === count
            ? options.groupStats
            : safeData.map(v => ({
                min: Number((v * 0.65).toFixed(2)),
                q1: Number((v * 0.82).toFixed(2)),
                median: v,
                q3: Number((v * 1.18).toFixed(2)),
                max: Number((v * 1.35).toFixed(2))
            }));
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    type: 'bar',
                    label: 'IQR (Q1–Q3)',
                    data: stats.map(s => [s.q1, s.q3]),
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.68),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1.5,
                    borderRadius: 4,
                    order: 2
                },
                {
                    type: 'line',
                    label: 'Median',
                    data: stats.map(s => s.median),
                    showLine: false,
                    pointRadius: 6,
                    pointStyle: 'rectRot',
                    pointBackgroundColor: '#f5ad55',
                    pointBorderColor: theme.panel,
                    order: 1
                },
                {
                    type: 'line',
                    label: 'Max',
                    data: stats.map(s => s.max),
                    showLine: false,
                    pointRadius: 4,
                    pointBackgroundColor: '#35c98b',
                    order: 1
                },
                {
                    type: 'line',
                    label: 'Min',
                    data: stats.map(s => s.min),
                    showLine: false,
                    pointRadius: 4,
                    pointBackgroundColor: '#fb7185',
                    order: 1
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);
        config.options.plugins.tooltip.callbacks = {
            label: (ctx) => {
                if (Array.isArray(ctx.raw)) {
                    return `${ctx.dataset.label}: ${ctx.raw[0].toLocaleString()} – ${ctx.raw[1].toLocaleString()}`;
                }
                return `${ctx.dataset.label}: ${Number(ctx.parsed.y).toLocaleString()}`;
            }
        };

    // 25. Min-Max Range & Mean
    } else if (type === 'errorBarRange') {
        const stats = Array.isArray(options.groupStats) && options.groupStats.length === count
            ? options.groupStats
            : safeData.map(v => ({
                min: Number((v * 0.7).toFixed(2)),
                mean: v,
                max: Number((v * 1.3).toFixed(2))
            }));
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    type: 'bar',
                    label: 'Min–Max Range',
                    data: stats.map(s => [s.min, s.max]),
                    barThickness: 8,
                    backgroundColor: hexAlpha(CHART_PALETTE[1], 0.45),
                    borderColor: CHART_PALETTE[1],
                    borderWidth: 1,
                    borderRadius: 4,
                    order: 2
                },
                {
                    type: 'line',
                    label: 'Mean',
                    data: stats.map(s => s.mean ?? s.median),
                    borderColor: CHART_PALETTE[4],
                    backgroundColor: CHART_PALETTE[4],
                    borderWidth: 2,
                    pointRadius: 6,
                    order: 1
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);

    // 26-28. Scatter, Bubble, Regression Scatter
    } else if (['scatter', 'bubble', 'regressionScatter'].includes(type)) {
        const rawPoints = Array.isArray(options.points) && options.points.length
            ? options.points
            : safeLabels.map((l, i) => ({
                x: !isNaN(parseFloat(l)) ? parseFloat(l) : i + 1,
                y: safeData[i],
                r: Math.max(5, Math.min(22, Math.abs(safeData[i]) / (Math.max(...safeData.map(Math.abs), 1) / 18) + 4))
            }));

        config.type = type === 'bubble' ? 'bubble' : 'scatter';
        const datasets = [{
            label: primaryLabel,
            data: rawPoints,
            backgroundColor: hexAlpha(CHART_PALETTE[0], 0.65),
            borderColor: CHART_PALETTE[0],
            borderWidth: 1.5,
            pointRadius: type === 'bubble' ? undefined : 5,
            pointHoverRadius: 8
        }];

        if (type === 'regressionScatter' && rawPoints.length >= 2) {
            const n = rawPoints.length;
            let sx = 0, sy = 0, sxx = 0, sxy = 0;
            rawPoints.forEach(p => {
                sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y;
            });
            const denom = (n * sxx - sx * sx) || 1;
            const slope = (n * sxy - sx * sy) / denom;
            const intercept = (sy - slope * sx) / n;
            const xs = rawPoints.map(p => p.x);
            const minX = Math.min(...xs);
            const maxX = Math.max(...xs);
            datasets.push({
                type: 'line',
                label: `Best Fit (y = ${slope.toFixed(2)}x + ${intercept.toFixed(1)})`,
                data: [
                    { x: minX, y: Number((slope * minX + intercept).toFixed(2)) },
                    { x: maxX, y: Number((slope * maxX + intercept).toFixed(2)) }
                ],
                borderColor: '#f5ad55',
                borderWidth: 2.5,
                pointRadius: 0,
                fill: false
            });
        }

        config.data = { datasets };
        config.options.scales = defaultGridScales(false, false);

    // 29. Pareto (80/20) Chart
    } else if (type === 'pareto') {
        const paired = safeLabels.map((l, i) => ({ l, v: Math.abs(safeData[i]) })).sort((a, b) => b.v - a.v);
        const total = paired.reduce((a, b) => a + b.v, 0) || 1;
        let cum = 0;
        const cumPct = paired.map(p => {
            cum += p.v;
            return Number(((cum / total) * 100).toFixed(1));
        });
        config.type = 'bar';
        config.data = {
            labels: paired.map(p => p.l),
            datasets: [
                {
                    type: 'bar',
                    label: primaryLabel,
                    data: paired.map(p => p.v),
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.78),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1,
                    borderRadius: 5,
                    yAxisID: 'y',
                    order: 2
                },
                {
                    type: 'line',
                    label: 'Cumulative %',
                    data: cumPct,
                    borderColor: '#f5ad55',
                    backgroundColor: '#f5ad55',
                    borderWidth: 2.5,
                    pointRadius: 4,
                    tension: 0.25,
                    yAxisID: 'y1',
                    order: 1
                }
            ]
        };
        config.options.scales = {
            ...defaultGridScales(false, false),
            y1: {
                position: 'right',
                min: 0,
                max: 100,
                grid: { drawOnChartArea: false },
                ticks: { color: '#f5ad55', font: { family: 'Inter', size: 11 }, callback: v => `${v}%` }
            }
        };

    // 30. Combo Bar & Line (Default / Combo)
    } else {
        config.type = 'bar';
        config.data = {
            labels: safeLabels,
            datasets: [
                {
                    type: 'bar',
                    label: primaryLabel,
                    data: safeData,
                    backgroundColor: hexAlpha(CHART_PALETTE[0], 0.72),
                    borderColor: CHART_PALETTE[0],
                    borderWidth: 1,
                    borderRadius: 6,
                    order: 2
                },
                {
                    type: 'line',
                    label: 'Rolling Trend',
                    data: safeData.map((v, idx, arr) => {
                        const start = Math.max(0, idx - 2);
                        const slice = arr.slice(start, idx + 1);
                        return Number((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(2));
                    }),
                    borderColor: CHART_PALETTE[3],
                    borderWidth: 2.5,
                    tension: 0.35,
                    fill: false,
                    pointRadius: 3.5,
                    order: 1
                }
            ]
        };
        config.options.scales = defaultGridScales(false, false);
    }

    // Apply custom options safely without wiping scales unless explicitly provided
    if (options.indexAxis) config.options.indexAxis = options.indexAxis;
    if (options.plugins) Object.assign(config.options.plugins, options.plugins);

    chartInstances[canvasId] = new Chart(ctx, config);
    return chartInstances[canvasId];
}

// ============ MULTI-DATASET CHART ============
function renderMultiChart(canvasId, type, labels, datasets, title, options = {}) {
    if (chartInstances[canvasId]) {
        chartInstances[canvasId].destroy();
        delete chartInstances[canvasId];
    }
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const theme = getChartThemeTokens();

    const chartDatasets = datasets.map((ds, i) => ({
        label: ds.label,
        data: ds.data,
        backgroundColor: ds.bgColor || getChartColorsAlpha(1, type === 'bar' ? 0.7 : 0.15)[0],
        borderColor: ds.borderColor || CHART_PALETTE[i % CHART_PALETTE.length],
        borderWidth: ds.borderWidth || (type === 'bar' ? 1 : 2.5),
        borderRadius: type === 'bar' ? 6 : 0,
        fill: ds.fill || false,
        tension: 0.4,
        pointRadius: type === 'line' ? 3 : 0,
        pointBackgroundColor: CHART_PALETTE[i % CHART_PALETTE.length],
        pointBorderColor: theme.panel,
        pointBorderWidth: 2,
        order: ds.order || 0,
        type: ds.type || undefined
    }));

    const config = {
        type: type,
        data: { labels, datasets: chartDatasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 800, easing: 'easeOutQuart' },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: {
                    display: true,
                    position: 'bottom',
                    labels: { color: theme.muted, font: { family: 'Inter', size: 11 }, padding: 16, usePointStyle: true }
                },
                title: {
                    display: !!title,
                    text: title,
                    color: theme.text,
                    font: { family: 'Inter', size: 14, weight: 700 },
                    padding: { bottom: 16 }
                },
                tooltip: {
                    backgroundColor: theme.panel,
                    borderColor: theme.line,
                    borderWidth: 1,
                    titleColor: theme.text,
                    bodyColor: theme.muted,
                    cornerRadius: 8,
                    padding: 10
                }
            },
            scales: defaultGridScales(false, false),
            ...options
        }
    };

    chartInstances[canvasId] = new Chart(ctx, config);
    return chartInstances[canvasId];
}

// ============ SPARKLINE (mini chart) ============
function renderSparkline(canvasId, data, color) {
    if (chartInstances[canvasId]) {
        chartInstances[canvasId].destroy();
        delete chartInstances[canvasId];
    }
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');

    const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, `rgba(${r},${g},${b},0.3)`);
    gradient.addColorStop(1, `rgba(${r},${g},${b},0.0)`);

    chartInstances[canvasId] = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(() => ''),
            datasets: [{
                data: data,
                borderColor: color,
                borderWidth: 2,
                backgroundColor: gradient,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHitRadius: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { enabled: false } },
            scales: { x: { display: false }, y: { display: false } },
            animation: { duration: 1000 }
        }
    });
    return chartInstances[canvasId];
}
