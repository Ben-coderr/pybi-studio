/* ====================================================================
   PyBI Studio – Visualization Studio (visualization.js)
   30 BI & Statistical Chart Types, Live Chart Search,
   Detailed Chart Guides & Importance, Data Aggregation & Report Export
   ==================================================================== */

const CHART_CATALOG = [
    // ---- COMPARISON (9) ----
    {
        id: 'bar',
        name: 'Bar Chart',
        category: 'Comparison',
        icon: 'fa-chart-column',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'vertical column compare ranking total sum',
        guide: 'Displays categorical groups along the horizontal X-axis and aggregated numeric values as vertical bar heights on the Y-axis. Best with up to 15–20 categories.',
        importance: 'The foundational comparison chart in BI. Because human eyes judge aligned bar lengths accurately, it prevents misinterpretation and immediately highlights top performers, laggards, and category gaps.'
    },
    {
        id: 'horizontalBar',
        name: 'Horizontal Bar Chart',
        category: 'Comparison',
        icon: 'fa-bars-staggered',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'ranking top leaderboard long labels sideways',
        guide: 'Flips the Bar Chart so categories sit on the vertical axis and values extend horizontally from left to right. Ideal when category names are long or ranked from highest to lowest.',
        importance: 'Crucial for executive leaderboards (top products, regions, departments) because horizontal labels remain readable without tilting text, making rank comparisons effortless.'
    },
    {
        id: 'groupedBar',
        name: 'Grouped Bar Chart',
        category: 'Comparison',
        icon: 'fa-chart-bar',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'cluster side by side multi series compare benchmark',
        guide: 'Places two bars side-by-side per category: your primary metric alongside a second numeric column (or dataset benchmark). Allows direct comparison within and across groups.',
        importance: 'Essential for side-by-side benchmarking (e.g., actual vs. target, revenue vs. cost, or two KPIs per segment), revealing where performance diverges across categories.'
    },
    {
        id: 'stackedBar',
        name: 'Stacked Bar Chart',
        category: 'Comparison',
        icon: 'fa-layer-group',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'cumulative composition total breakdown multi part',
        guide: 'Stacks the primary metric and secondary series vertically on top of each other so the total bar height shows the combined sum while colored segments show each component.',
        importance: 'Simultaneously communicates both overall category totals and internal composition, helping analysts see whether total growth is driven by one component or all parts.'
    },
    {
        id: 'percentStackedBar',
        name: '100% Stacked Bar Chart',
        category: 'Comparison',
        icon: 'fa-percent',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'normalized relative share proportion percentage',
        guide: 'Normalizes every bar to 100% height so each segment shows its relative percentage share within that category regardless of absolute volume differences.',
        importance: 'Critical when comparing mix or proportions across groups of vastly different sizes (e.g., small vs. large regions), isolating structural shifts from scale effects.'
    },
    {
        id: 'divergingBar',
        name: 'Diverging Deviation Bar',
        category: 'Comparison',
        icon: 'fa-arrows-left-right',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'positive negative variance above below average mean',
        guide: 'Centers the axis at the dataset mean and extends green bars right for above-average groups and red bars left for below-average groups.',
        importance: 'Instantly separates outperformers from underperformers relative to a zero or mean baseline, making variance analysis and exception reporting immediately actionable.'
    },
    {
        id: 'lollipop',
        name: 'Lollipop Chart',
        category: 'Comparison',
        icon: 'fa-circle-dot',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'clean minimal stem dot ranking many categories',
        guide: 'Replaces thick bars with thin stems topped by circular dots encoding the exact value at the tip.',
        importance: 'Reduces visual ink and clutter ("chartjunk") when comparing many categories with similar values, keeping focus sharply on exact endpoint positions.'
    },
    {
        id: 'bullet',
        name: 'Bullet KPI Chart',
        category: 'Comparison',
        icon: 'fa-bullseye',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'target goal kpi performance benchmark threshold',
        guide: 'Overlays a crisp foreground actual-value bar inside a wider background benchmark band to show progress toward a goal.',
        importance: 'Invented specifically for BI dashboards as a compact replacement for bulky gauges—revealing in a glance which categories hit, exceed, or miss target.'
    },
    {
        id: 'funnel',
        name: 'Funnel Chart',
        category: 'Business & Flow',
        icon: 'fa-filter',
        dataNeeded: 'Stage Category (X) + Numeric (Y)',
        keywords: 'conversion pipeline stages dropoff sales onboarding',
        guide: 'Sorts categories from largest to smallest and centers horizontal bars symmetrically to resemble a narrowing funnel across sequential stages.',
        importance: 'Indispensable for analyzing sequential conversion pipelines (leads → trials → purchases, or workflow bottlenecks), pinpointing exactly where the largest drop-off occurs.'
    },
    {
        id: 'waterfall',
        name: 'Waterfall Chart',
        category: 'Business & Flow',
        icon: 'fa-stairs',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'bridge cumulative profit loss contribution total',
        guide: 'Plots floating bars showing how positive (green) and negative (red) contributions add up step-by-step from zero to a final Total bar.',
        importance: 'The gold-standard financial and operational bridge chart—explaining not just the final total, but how each factor added to or subtracted from the net outcome.'
    },

    // ---- TREND & TIME SERIES (5) ----
    {
        id: 'line',
        name: 'Line Chart',
        category: 'Trend & Time',
        icon: 'fa-chart-line',
        dataNeeded: 'Ordered/Date (X) + Numeric (Y)',
        keywords: 'time series trend growth trajectory continuous',
        guide: 'Connects sequential data points with a continuous line to reveal direction, velocity, seasonality, and turning points over ordered intervals.',
        importance: 'The primary tool for temporal intelligence—tracking momentum, spotting seasonal cycles, and detecting anomalies or sudden regime shifts early.'
    },
    {
        id: 'multiLine',
        name: 'Multi-Series Line Chart',
        category: 'Trend & Time',
        icon: 'fa-wave-square',
        dataNeeded: 'Ordered/Date (X) + Numeric (Y)',
        keywords: 'compare trends benchmark dashed moving average',
        guide: 'Plots the primary series alongside a dashed comparison/benchmark series on the same axes to compare trajectories directly.',
        importance: 'Reveals whether two metrics move in sync, lag behind each other, or diverge over time—essential for tracking actuals against forecasts or peer benchmarks.'
    },
    {
        id: 'area',
        name: 'Area Chart',
        category: 'Trend & Time',
        icon: 'fa-chart-area',
        dataNeeded: 'Ordered/Date (X) + Numeric (Y)',
        keywords: 'volume magnitude filled trend cumulative',
        guide: 'Fills the space beneath a line chart with translucent color, adding visual weight to the magnitude beneath the trend curve.',
        importance: 'Emphasizes total volume or accumulated scale over time rather than just rate of change, making growth surges and capacity utilization immediately tangible.'
    },
    {
        id: 'stackedArea',
        name: 'Stacked Area Chart',
        category: 'Trend & Time',
        icon: 'fa-mountain',
        dataNeeded: 'Ordered/Date (X) + Numeric (Y)',
        keywords: 'cumulative layers composition over time',
        guide: 'Layers multiple filled area curves vertically so the top edge shows the combined total while each colored band tracks a sub-series over time.',
        importance: 'Combines trend analysis with part-to-whole composition—ideal for seeing how individual segments contribute to overall growth across time.'
    },
    {
        id: 'steppedLine',
        name: 'Stepped Line Chart',
        category: 'Trend & Time',
        icon: 'fa-diagram-next',
        dataNeeded: 'Ordered/Date (X) + Numeric (Y)',
        keywords: 'discrete step change pricing tier inventory status',
        guide: 'Connects points with horizontal and vertical right-angle steps instead of diagonal slopes, showing values remain constant until an instantaneous change.',
        importance: 'Prevents misleading interpolation when data changes in discrete jumps (price revisions, tax brackets, headcount, inventory restocks, or SLA states).'
    },

    // ---- PART-TO-WHOLE (5) ----
    {
        id: 'pie',
        name: 'Pie Chart',
        category: 'Part-to-Whole',
        icon: 'fa-chart-pie',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'share proportion slice percentage circle',
        guide: 'Divides a full circle into proportional wedge slices summing to 100%. Works best when there are 2–6 distinct categories.',
        importance: 'Universally understood by non-technical stakeholders for showing simple budget, market-share, or demographic splits where one or two slices dominate.'
    },
    {
        id: 'doughnut',
        name: 'Doughnut Chart',
        category: 'Part-to-Whole',
        icon: 'fa-circle-notch',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'ring donut share proportion modern kpi',
        guide: 'A hollow-center variant of the Pie Chart that encourages readers to compare arc lengths rather than wedge areas.',
        importance: 'Cleaner and easier to scan than a filled pie chart in modern BI dashboards, keeping visual balance when displaying 3–7 share categories.'
    },
    {
        id: 'semiDoughnut',
        name: 'Semi-Doughnut Gauge',
        category: 'Part-to-Whole',
        icon: 'fa-gauge-high',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'half circle gauge arc meter proportion',
        guide: 'Renders proportions across a 180-degree half-ring arc, mimicking an executive dial or meter.',
        importance: 'Saves vertical dashboard space while offering a high-impact visual summary of share splits or capacity allocation.'
    },
    {
        id: 'polarArea',
        name: 'Polar Area Chart',
        category: 'Part-to-Whole',
        icon: 'fa-sun',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'nightingale rose coxcomb radial radius magnitude',
        guide: 'Gives every category an equal angle while varying the radius from the center according to each category’s value (Nightingale Rose style).',
        importance: 'Dramatically accentuates differences between high and low categories—ideal for cyclical phenomena, seasonal intensity, or executive spotlighting.'
    },
    {
        id: 'radar',
        name: 'Radar (Spider) Chart',
        category: 'Part-to-Whole',
        icon: 'fa-spider',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'multivariate web profile score strengths weaknesses',
        guide: 'Plots categories as spokes radiating from a central zero point and connects values into a closed polygon.',
        importance: 'Reveals balanced vs. lopsided multi-dimensional profiles at a glance (e.g., comparing KPI dimensions, skill ratings, or sensor metrics).'
    },

    // ---- DISTRIBUTION & STATISTICS (5) ----
    {
        id: 'histogram',
        name: 'Histogram',
        category: 'Distribution',
        icon: 'fa-chart-simple',
        dataNeeded: 'Numeric Column (Y)',
        keywords: 'frequency bins distribution bell curve skewness',
        guide: 'Automatically groups continuous numeric values into contiguous equal-width bins and plots the count (frequency) of records falling into each bin.',
        importance: 'Vital before modeling or decision-making: exposes skewness, bimodal clusters, data gaps, and outliers that simple averages completely hide.'
    },
    {
        id: 'frequencyPolygon',
        name: 'Frequency Polygon',
        category: 'Distribution',
        icon: 'fa-draw-polygon',
        dataNeeded: 'Numeric Column (Y)',
        keywords: 'distribution shape curve bins density',
        guide: 'Connects the midpoints of histogram frequency bins with straight segments and shaded area to highlight the overall shape of a numeric distribution.',
        importance: 'Makes distribution symmetry, tail heaviness, and peaks easier to trace visually than blocky bars, especially for continuous measurements.'
    },
    {
        id: 'cumulativeDistribution',
        name: 'Cumulative Ogive',
        category: 'Distribution',
        icon: 'fa-arrow-trend-up',
        dataNeeded: 'Numeric Column (Y)',
        keywords: 'percentile cdf running total threshold 80% 90%',
        guide: 'Plots the running cumulative percentage (0% to 100%) across sorted value bins from left to right.',
        importance: 'Answers percentile questions directly (e.g., "What % of orders are under $200?" or "What is the 90th percentile latency?"), critical for SLA and pricing analysis.'
    },
    {
        id: 'boxPlotSummary',
        name: 'Box & Whisker Summary',
        category: 'Distribution',
        icon: 'fa-box-open',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'quartile iqr median min max spread outliers',
        guide: 'Displays each category’s Interquartile Range (Q1 to Q3 box), Median diamond, Minimum, and Maximum calculated directly from raw rows.',
        importance: 'Reveals spread, consistency, and skew across groups—essential in operations, quality control, and ML feature auditing where averages alone mislead.'
    },
    {
        id: 'errorBarRange',
        name: 'Min–Max Range & Mean',
        category: 'Distribution',
        icon: 'fa-arrows-up-down',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'interval confidence volatility spread high low mean',
        guide: 'Draws vertical min-to-max range bars for each category with a connected trend line marking each group’s arithmetic mean.',
        importance: 'Shows volatility and risk alongside average performance—helping decision-makers distinguish stable categories from wildly fluctuating ones.'
    },

    // ---- RELATIONSHIP & CORRELATION (3) ----
    {
        id: 'scatter',
        name: 'Scatter Plot',
        category: 'Relationship',
        icon: 'fa-braille',
        dataNeeded: 'Numeric (X) + Numeric (Y)',
        keywords: 'correlation xy points clusters outliers relationship',
        guide: 'Plots individual records as (X, Y) coordinates on two numeric axes without aggregating them into categories.',
        importance: 'The premier chart for discovering correlation (positive, negative, non-linear), natural clusters, and anomalous outliers before building ML models.'
    },
    {
        id: 'bubble',
        name: 'Bubble Chart',
        category: 'Relationship',
        icon: 'fa-circle-nodes',
        dataNeeded: 'Numeric (X) + Numeric (Y) + Size',
        keywords: '3d multivariate magnitude radius scatter',
        guide: 'Extends a Scatter Plot by encoding a third numeric dimension (or Y magnitude) into the radius of each circular bubble.',
        importance: 'Compresses three variables into one 2D view—ideal for portfolio analysis (e.g., Price vs. Quantity sized by Revenue or Risk vs. Return sized by Capital).'
    },
    {
        id: 'regressionScatter',
        name: 'Scatter + Regression Line',
        category: 'Relationship',
        icon: 'fa-square-root-variable',
        dataNeeded: 'Numeric (X) + Numeric (Y)',
        keywords: 'trendline linear fit ols slope prediction correlation',
        guide: 'Combines raw (X, Y) scatter points with an Ordinary Least Squares best-fit linear equation (y = mx + b) drawn right across the cloud.',
        importance: 'Quantifies the linear relationship visually and mathematically—letting analysts immediately gauge trend direction, slope strength, and residual spread.'
    },

    // ---- BUSINESS & FLOW / PARETO / COMBO (2) ----
    {
        id: 'pareto',
        name: 'Pareto (80/20) Chart',
        category: 'Business & Flow',
        icon: 'fa-ranking-star',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: '80 20 vital few cumulative priority root cause',
        guide: 'Sorts categories in descending order as bars (left axis) while overlaying a cumulative percentage curve from 0% to 100% (right axis).',
        importance: 'Operationalizes the 80/20 principle—identifying the "vital few" causes, defects, or products generating ~80% of total impact so teams prioritize effectively.'
    },
    {
        id: 'combo',
        name: 'Combo Bar & Trend Line',
        category: 'Business & Flow',
        icon: 'fa-chart-line',
        dataNeeded: 'Category (X) + Numeric (Y)',
        keywords: 'dual bar line moving average hybrid',
        guide: 'Pairs vertical bars for raw category values with a smoothed rolling-average line on the same plot.',
        importance: 'Bridges discrete magnitude comparisons and continuous trend smoothing in one compact chart—great for spotting whether individual groups beat the rolling norm.'
    }
];

let activeBuilderCategory = 'All';
let activeGuideCategory = 'All';

function getChartCategories() {
    const cats = ['All'];
    CHART_CATALOG.forEach(c => {
        if (!cats.includes(c.category)) cats.push(c.category);
    });
    return cats;
}

function initVisualizationStudio() {
    renderCategoryPills('vizCategoryPills', activeBuilderCategory, 'setVizBuilderCategory');
    renderCategoryPills('vizGuideCategoryPills', activeGuideCategory, 'setVizGuideCategory');
    filterVizChartTypes(false);
    renderSelectedChartGuide();
    renderVizGuideTab();
}

function renderCategoryPills(containerId, activeCat, handlerName) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const cats = getChartCategories();
    container.innerHTML = cats.map(cat => {
        const count = cat === 'All' ? CHART_CATALOG.length : CHART_CATALOG.filter(c => c.category === cat).length;
        return `<button type="button" class="cat-pill ${cat === activeCat ? 'active' : ''}" onclick="${handlerName}('${cat}')">${cat} (${count})</button>`;
    }).join('');
}

function setVizBuilderCategory(cat) {
    activeBuilderCategory = cat;
    renderCategoryPills('vizCategoryPills', activeBuilderCategory, 'setVizBuilderCategory');
    filterVizChartTypes(true);
}

function setVizGuideCategory(cat) {
    activeGuideCategory = cat;
    renderCategoryPills('vizGuideCategoryPills', activeGuideCategory, 'setVizGuideCategory');
    renderVizGuideTab();
}

function filterVizChartTypes(autoSelectFirst = true) {
    const select = document.getElementById('vizChartType');
    const searchInput = document.getElementById('vizChartSearch');
    const countPill = document.getElementById('vizMatchCount');
    if (!select) return;

    const query = (searchInput?.value || '').trim().toLowerCase();
    const prevValue = select.value;

    const matches = CHART_CATALOG.filter(c => {
        const catOk = activeBuilderCategory === 'All' || c.category === activeBuilderCategory;
        if (!catOk) return false;
        if (!query) return true;
        return (
            c.name.toLowerCase().includes(query) ||
            c.id.toLowerCase().includes(query) ||
            c.category.toLowerCase().includes(query) ||
            c.keywords.toLowerCase().includes(query) ||
            c.guide.toLowerCase().includes(query) ||
            c.importance.toLowerCase().includes(query)
        );
    });

    if (countPill) {
        countPill.textContent = `${matches.length} / ${CHART_CATALOG.length}`;
    }

    if (!matches.length) {
        select.innerHTML = `<option value="">No matching chart found</option>`;
        renderSelectedChartGuide();
        return;
    }

    select.innerHTML = matches.map(c =>
        `<option value="${c.id}">[${c.category}] ${c.name}</option>`
    ).join('');

    if (matches.some(c => c.id === prevValue)) {
        select.value = prevValue;
    } else if (autoSelectFirst) {
        select.value = matches[0].id;
    }

    renderSelectedChartGuide();
    if (AppState.dataset && AppState.columns.length) {
        updateVizPreview();
    }
}

function onVizChartTypeChange() {
    renderSelectedChartGuide();
    updateVizPreview();
}

function escapeVizHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderSelectedChartGuide() {
    const container = document.getElementById('vizSelectedGuideCard');
    const select = document.getElementById('vizChartType');
    if (!container) return;

    const chartId = select?.value;
    if (select && !chartId) {
        container.innerHTML = `
            <div class="empty-state" style="padding:20px;">
                <i class="fa-solid fa-magnifying-glass"></i>
                <p>No chart matches your current search or category filter.</p>
                <button class="btn-secondary btn-sm" style="margin-top:8px;" onclick="resetVizChartFilter()">Show All 30 Charts</button>
            </div>
        `;
        return;
    }
    const meta = CHART_CATALOG.find(c => c.id === (chartId || 'bar')) || CHART_CATALOG[0];

    container.innerHTML = `
        <div class="guide-card-header" style="margin-bottom:12px;">
            <div>
                <div class="eyebrow" style="margin-bottom:4px;">Selected Chart Guide &amp; Importance</div>
                <div class="guide-card-title" style="font-size:17px;">
                    <i class="fa-solid ${meta.icon}"></i> ${meta.name}
                </div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="guide-badge">${meta.category}</span>
                <span class="guide-meta-tag"><i class="fa-solid fa-table-columns"></i> ${meta.dataNeeded}</span>
            </div>
        </div>
        <div class="report-two-col">
            <div class="guide-block">
                <strong><i class="fa-solid fa-book-open"></i> How It Works (Chart Guide)</strong>
                ${meta.guide}
            </div>
            <div class="guide-block guide-importance">
                <strong><i class="fa-solid fa-star"></i> Importance of This Chart</strong>
                ${meta.importance}
            </div>
        </div>
    `;
}

function renderVizGuideTab() {
    const grid = document.getElementById('vizGuideGrid');
    if (!grid) return;

    const q = (document.getElementById('vizGuideSearch')?.value || '').trim().toLowerCase();
    const currentSelected = document.getElementById('vizChartType')?.value;

    const filtered = CHART_CATALOG.filter(c => {
        const catOk = activeGuideCategory === 'All' || c.category === activeGuideCategory;
        if (!catOk) return false;
        if (!q) return true;
        return (
            c.name.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            c.keywords.toLowerCase().includes(q) ||
            c.guide.toLowerCase().includes(q) ||
            c.importance.toLowerCase().includes(q) ||
            c.dataNeeded.toLowerCase().includes(q)
        );
    });

    if (!filtered.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><i class="fa-solid fa-magnifying-glass"></i><p>No charts match "${q}". Try searching "bar", "line", "scatter", "pareto", or "distribution".</p></div>`;
        return;
    }

    const catColors = {
        'Comparison': '',
        'Trend & Time': 'cyan',
        'Part-to-Whole': 'violet',
        'Distribution': 'orange',
        'Relationship': 'green',
        'Business & Flow': 'rose'
    };

    grid.innerHTML = filtered.map((c, idx) => `
        <div class="guide-card ${c.id === currentSelected ? 'selected-guide' : ''}">
            <div class="guide-card-header">
                <div class="guide-card-title">
                    <i class="fa-solid ${c.icon}"></i>
                    <span>${idx + 1}. ${c.name}</span>
                </div>
                <span class="guide-badge ${catColors[c.category] || ''}">${c.category}</span>
            </div>
            <div class="guide-meta-row">
                <span class="guide-meta-tag"><i class="fa-solid fa-database"></i> ${c.dataNeeded}</span>
            </div>
            <div class="guide-block">
                <strong>Chart Guide</strong>
                ${c.guide}
            </div>
            <div class="guide-block guide-importance">
                <strong>Importance</strong>
                ${c.importance}
            </div>
            <button class="btn-secondary full-width" style="margin-top:auto;" onclick="selectChartFromGuide('${c.id}')">
                <i class="fa-solid fa-play"></i> Use ${c.name}
            </button>
        </div>
    `).join('');
}

function resetVizChartFilter() {
    activeBuilderCategory = 'All';
    const searchEl = document.getElementById('vizChartSearch');
    if (searchEl) searchEl.value = '';
    renderCategoryPills('vizCategoryPills', 'All', 'setVizBuilderCategory');
    filterVizChartTypes(true);
}

function selectChartFromGuide(chartId) {
    activeBuilderCategory = 'All';
    const searchEl = document.getElementById('vizChartSearch');
    if (searchEl) searchEl.value = '';
    renderCategoryPills('vizCategoryPills', 'All', 'setVizBuilderCategory');
    filterVizChartTypes(false);

    const select = document.getElementById('vizChartType');
    if (select) {
        select.value = chartId;
        onVizChartTypeChange();
    }

    // Switch back to Builder tab
    const builderTabBtn = document.getElementById('vizTabBuilder');
    if (builderTabBtn) builderTabBtn.click();
    showToast(`Selected ${CHART_CATALOG.find(c => c.id === chartId)?.name || chartId}`);
}

function populateVizSelects() {
    initVisualizationStudio();
    const xSel = document.getElementById('vizXAxis');
    const ySel = document.getElementById('vizYAxis');
    if (!xSel || !ySel || !AppState.columns.length) return;

    xSel.innerHTML = '';
    ySel.innerHTML = '';
    AppState.columns.forEach(col => {
        const safeCol = escapeVizHtml(col);
        xSel.innerHTML += `<option value="${safeCol}">${safeCol}</option>`;
        ySel.innerHTML += `<option value="${safeCol}">${safeCol}</option>`;
    });

    const cats = AppState.columns.filter(c => AppState.types[c] === 'categorical' || AppState.types[c] === 'datetime');
    const nums = AppState.columns.filter(c => AppState.types[c] === 'numeric');
    if (cats.length) xSel.value = cats[0];
    if (nums.length) ySel.value = nums[0];

    updateVizPreview();
}

// Prepares labels, values, and rich extra options for all 30 chart types
function prepareChartRenderData(data, type, xCol, yCol, agg) {
    const numCols = AppState.columns.filter(c => AppState.types[c] === 'numeric');

    // Distribution binning charts (histogram, frequencyPolygon, cumulativeDistribution)
    if (['histogram', 'frequencyPolygon', 'cumulativeDistribution'].includes(type)) {
        let nums = data.map(r => parseFloat(r[yCol])).filter(v => !isNaN(v));
        if (!nums.length) nums = data.map(r => parseFloat(r[xCol])).filter(v => !isNaN(v));
        if (nums.length >= 2) {
            const min = Math.min(...nums);
            const max = Math.max(...nums);
            const bins = Math.min(12, Math.max(5, Math.round(Math.sqrt(nums.length))));
            const step = (max - min) / bins || 1;
            const counts = Array(bins).fill(0);
            const labels = [];
            for (let i = 0; i < bins; i++) {
                const lo = min + i * step;
                const hi = lo + step;
                labels.push(`${lo.toFixed(1)}–${hi.toFixed(1)}`);
            }
            nums.forEach(n => {
                let idx = Math.floor((n - min) / step);
                if (idx >= bins) idx = bins - 1;
                if (idx < 0) idx = 0;
                counts[idx]++;
            });
            return {
                chartData: { labels, values: counts },
                extraOptions: { primaryLabel: `Frequency (${yCol})` }
            };
        }
    }

    // Raw X/Y point charts (scatter, bubble, regressionScatter)
    if (['scatter', 'bubble', 'regressionScatter'].includes(type)) {
        const sizeCol = numCols.find(c => c !== xCol && c !== yCol);
        const points = [];
        const labels = [];
        const values = [];
        const sample = data.slice(0, 250);
        sample.forEach((r, idx) => {
            const xRaw = parseFloat(r[xCol]);
            const yRaw = parseFloat(r[yCol]);
            if (!isNaN(yRaw)) {
                const xVal = !isNaN(xRaw) ? xRaw : idx + 1;
                const sRaw = sizeCol ? Math.abs(parseFloat(r[sizeCol])) : Math.abs(yRaw);
                points.push({ x: xVal, y: yRaw, s: isNaN(sRaw) ? 1 : sRaw });
                labels.push(String(xVal));
                values.push(yRaw);
            }
        });
        if (points.length) {
            const maxS = Math.max(...points.map(p => p.s), 1);
            const scaledPoints = points.map(p => ({
                x: p.x,
                y: p.y,
                r: Number((4 + (p.s / maxS) * 18).toFixed(1))
            }));
            return {
                chartData: { labels: labels.slice(0, 25), values: values.slice(0, 25) },
                extraOptions: { points: scaledPoints, primaryLabel: `${yCol} vs ${xCol}` }
            };
        }
    }

    // Grouped / Stacked / Box / Range / Multi-series
    const chartData = aggregateData(data, xCol, yCol, agg);
    const extraOptions = { primaryLabel: `${agg.toUpperCase()}(${yCol})` };

    // Compute per-group quartile stats for boxPlotSummary & errorBarRange
    if (['boxPlotSummary', 'errorBarRange'].includes(type)) {
        const groups = {};
        data.forEach(r => {
            const k = String(r[xCol] ?? 'null');
            const v = parseFloat(r[yCol]);
            if (!isNaN(v)) {
                if (!groups[k]) groups[k] = [];
                groups[k].push(v);
            }
        });
        extraOptions.groupStats = chartData.labels.map(lbl => {
            const arr = (groups[lbl] || [0]).slice().sort((a, b) => a - b);
            const n = arr.length;
            const mean = arr.reduce((a, b) => a + b, 0) / n;
            return {
                min: Number(arr[0].toFixed(2)),
                q1: Number(arr[Math.floor(n * 0.25)].toFixed(2)),
                median: Number(arr[Math.floor(n * 0.5)].toFixed(2)),
                q3: Number(arr[Math.floor(n * 0.75)].toFixed(2)),
                max: Number(arr[n - 1].toFixed(2)),
                mean: Number(mean.toFixed(2))
            };
        });
    }

    // Secondary series for multi-series comparison charts
    if (['groupedBar', 'stackedBar', 'percentStackedBar', 'multiLine', 'stackedArea', 'bullet'].includes(type)) {
        const altCol = numCols.find(c => c !== yCol);
        if (altCol) {
            const altGroups = {};
            data.forEach(r => {
                const k = String(r[xCol] ?? 'null');
                const v = parseFloat(r[altCol]);
                if (!isNaN(v)) {
                    if (!altGroups[k]) altGroups[k] = [];
                    altGroups[k].push(v);
                }
            });
            extraOptions.secondaryData = chartData.labels.map(lbl => {
                const arr = altGroups[lbl] || [];
                if (!arr.length) return 0;
                if (agg === 'mean') return Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2));
                if (agg === 'count') return arr.length;
                if (agg === 'min') return Math.min(...arr);
                if (agg === 'max') return Math.max(...arr);
                return Number(arr.reduce((a, b) => a + b, 0).toFixed(2));
            });
            extraOptions.secondaryLabel = `${agg.toUpperCase()}(${altCol})`;
        }
    }

    return { chartData, extraOptions };
}

function updateVizPreview() {
    if (!AppState.dataset || !AppState.columns.length) return;
    const container = document.getElementById('vizPreviewContainer');
    if (!container) return;

    const type = document.getElementById('vizChartType')?.value;
    if (!type) return;
    const xCol = document.getElementById('vizXAxis').value;
    const yCol = document.getElementById('vizYAxis').value;
    const agg = document.getElementById('vizAgg').value;
    const meta = CHART_CATALOG.find(c => c.id === type);
    const title = document.getElementById('vizTitle').value || `${meta ? meta.name : type}: ${agg.toUpperCase()} of ${yCol} by ${xCol}`;

    if (!xCol) return;

    const { chartData, extraOptions } = prepareChartRenderData(AppState.dataset, type, xCol, yCol, agg);

    const isDistribution = ['histogram', 'frequencyPolygon', 'cumulativeDistribution'].includes(type);
    const isScatterLike = ['scatter', 'bubble', 'regressionScatter'].includes(type);
    const col1Header = isDistribution ? `${yCol} Bin` : xCol;
    const col2Header = isDistribution ? 'Frequency (Count)' : isScatterLike ? yCol : `${agg.toUpperCase()}(${yCol})`;
    const dec = typeof getDecimalPlaces === 'function' ? getDecimalPlaces() : 2;

    container.innerHTML = `
        <div style="width:100%;height:380px;position:relative;">
            <canvas id="vizCanvas"></canvas>
        </div>
        <div style="margin-top:16px;width:100%;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
                <h4 style="font-size:13px;color:var(--muted);"><i class="fa-solid fa-table"></i> Underlying Data Table (${chartData.labels.length} ${isDistribution ? 'bins' : isScatterLike ? 'sampled points' : 'groups'})</h4>
                <div style="display:flex;gap:6px;">
                    <button class="btn-sm" onclick="downloadVizData()"><i class="fa-solid fa-file-csv"></i> Download CSV</button>
                    <button class="btn-sm" onclick="downloadVizImage()"><i class="fa-solid fa-image"></i> Download PNG</button>
                </div>
            </div>
            <div class="data-table-container" style="max-height:180px;">
                <table>
                    <thead><tr><th>${escapeVizHtml(col1Header)}</th><th>${escapeVizHtml(col2Header)}</th></tr></thead>
                    <tbody>
                        ${chartData.labels.map((l, i) => `<tr><td>${escapeVizHtml(l)}</td><td>${typeof chartData.values[i] === 'number' ? chartData.values[i].toLocaleString(undefined, { maximumFractionDigits: dec }) : escapeVizHtml(chartData.values[i])}</td></tr>`).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    AppState.currentVizData = { title, type, xCol, yCol, agg, chartData, extraOptions };
    renderChart('vizCanvas', type, chartData.labels, chartData.values, title, extraOptions);
}

function aggregateData(data, xCol, yCol, agg) {
    const groups = {};
    data.forEach(row => {
        const key = String(row[xCol] ?? 'null');
        if (!groups[key]) groups[key] = [];
        const v = parseFloat(row[yCol]);
        if (!isNaN(v)) groups[key].push(v);
        else if (agg === 'count') groups[key].push(1);
    });

    const entries = Object.entries(groups).map(([label, arr]) => {
        let val = 0;
        if (arr.length) {
            switch (agg) {
                case 'sum': val = arr.reduce((a, b) => a + b, 0); break;
                case 'mean': val = arr.reduce((a, b) => a + b, 0) / arr.length; break;
                case 'count': val = arr.length; break;
                case 'min': val = Math.min(...arr); break;
                case 'max': val = Math.max(...arr); break;
                case 'median': {
                    const sorted = [...arr].sort((a, b) => a - b);
                    const mid = Math.floor(sorted.length / 2);
                    val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
                    break;
                }
                default: val = arr.reduce((a, b) => a + b, 0);
            }
        }
        return { label, val };
    });

    entries.sort((a, b) => b.val - a.val);
    const top = entries.slice(0, 20);
    return {
        labels: top.map(e => e.label),
        values: top.map(e => Number(e.val.toFixed(2)))
    };
}

function createChartSpecFromViz(vizData) {
    return {
        id: 'chart_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        type: vizData.type,
        x: vizData.xCol,
        y: vizData.yCol,
        agg: vizData.agg,
        title: vizData.title,
        labels: vizData.chartData.labels,
        values: vizData.chartData.values,
        extraOptions: vizData.extraOptions || {}
    };
}

function addToReport() {
    if (!AppState.currentVizData) {
        showToast('Generate a chart preview first', 'fa-triangle-exclamation');
        return;
    }
    const spec = createChartSpecFromViz(AppState.currentVizData);
    AppState.charts.push(spec);
    updateDatasetCard();
    showToast(`Added '${spec.title}' to Report (${AppState.charts.length} charts)`);
    if (typeof renderReportPage === 'function') renderReportPage();
}

function pinAndStartOtherChart() {
    if (!AppState.dataset) {
        showToast('Upload a dataset first', 'fa-triangle-exclamation');
        return;
    }
    if (!AppState.currentVizData) {
        updateVizPreview();
    }
    if (!AppState.currentVizData) {
        showToast('Configure a chart first before adding another', 'fa-triangle-exclamation');
        return;
    }

    AppState.vizBoard = AppState.vizBoard || [];
    const spec = createChartSpecFromViz(AppState.currentVizData);
    AppState.vizBoard.push(spec);
    if (typeof updateDatasetCard === 'function') updateDatasetCard();
    renderVizBoard();

    // Advance chart type / clear custom title so the user can build the next chart right away
    const titleInput = document.getElementById('vizTitle');
    if (titleInput) titleInput.value = '';
    const typeSel = document.getElementById('vizChartType');
    if (typeSel && typeSel.options.length > 1) {
        typeSel.selectedIndex = (typeSel.selectedIndex + 1) % typeSel.options.length;
        onVizChartTypeChange();
    } else {
        updateVizPreview();
    }

    showToast(`Saved '${spec.title}' to Visualization Studio — ready to build your next chart!`);
}

function removeCurrentVizChart() {
    if (typeof chartInstances !== 'undefined' && chartInstances['vizCanvas']) {
        chartInstances['vizCanvas'].destroy();
        delete chartInstances['vizCanvas'];
    }
    const canvas = document.getElementById('vizCanvas');
    if (canvas && typeof Chart !== 'undefined') {
        const existing = Chart.getChart(canvas);
        if (existing) existing.destroy();
    }
    AppState.currentVizData = null;
    const titleInput = document.getElementById('vizTitle');
    if (titleInput) titleInput.value = '';
    const container = document.getElementById('vizPreviewContainer');
    if (container) {
        container.innerHTML = `
            <div class="empty-state" style="padding:30px 16px;">
                <i class="fa-solid fa-chart-column"></i>
                <p>This chart has been removed from preview.</p>
                <div style="margin-top:12px;">
                    <button class="btn-secondary" onclick="updateVizPreview()"><i class="fa-solid fa-rotate-right"></i> Build New Chart Preview</button>
                </div>
            </div>
        `;
    }
    showToast('Current chart removed from preview');
}

function renderVizBoard() {
    const section = document.getElementById('vizBoardSection');
    if (!section) return;
    const board = AppState.vizBoard || [];
    if (!board.length) {
        section.innerHTML = '';
        return;
    }

    section.innerHTML = `
        <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
                <div>
                    <h3 style="margin-bottom:4px;"><i class="fa-solid fa-layer-group"></i> Added Charts in Visualization Studio (${board.length})</h3>
                    <p class="text-muted">Compare multiple charts side by side, edit any chart, send to Report Builder, or remove individual charts.</p>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button class="btn-primary btn-sm" onclick="addAllVizBoardToReport()"><i class="fa-solid fa-file-circle-plus"></i> Add All to Report</button>
                    <button class="btn-secondary btn-sm" style="color:var(--red);" onclick="clearVizBoard()"><i class="fa-solid fa-trash"></i> Remove All</button>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(360px, 1fr));gap:18px;">
                ${board.map((c, i) => `
                    <div class="card" style="margin-bottom:0;border:1px solid var(--line);">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                            <div style="font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${c.title}">${c.title}</div>
                            <div style="display:flex;gap:4px;flex-shrink:0;">
                                <button class="btn-sm" title="Load into Builder" onclick="editVizBoardChart(${i})"><i class="fa-solid fa-pen"></i></button>
                                <button class="btn-sm" title="Add to Report" onclick="addVizBoardChartToReport(${i})"><i class="fa-solid fa-plus"></i> Report</button>
                                <button class="btn-sm" title="Remove this chart" style="color:var(--red);" onclick="removeVizBoardChart(${i})"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                        <div style="height:240px;position:relative;">
                            <canvas id="vizBoardCanvas_${i}"></canvas>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:11px;color:var(--muted);">
                            <span>${c.type} · ${c.agg || 'val'} of ${c.y} by ${c.x}</span>
                            <span>${c.labels?.length || 0} groups</span>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    requestAnimationFrame(() => {
        board.forEach((c, i) => {
            renderChart(`vizBoardCanvas_${i}`, c.type, c.labels, c.values, '', c.extraOptions || {});
        });
    });
}

function removeVizBoardChart(idx) {
    if (!AppState.vizBoard || idx < 0 || idx >= AppState.vizBoard.length) return;
    const removed = AppState.vizBoard.splice(idx, 1)[0];
    if (typeof updateDatasetCard === 'function') updateDatasetCard();
    renderVizBoard();
    showToast(`Removed '${removed.title}'`);
}

function clearVizBoard() {
    AppState.vizBoard = [];
    if (typeof updateDatasetCard === 'function') updateDatasetCard();
    renderVizBoard();
    showToast('Removed all added charts from Visualization Studio');
}

function editVizBoardChart(idx) {
    const c = AppState.vizBoard?.[idx];
    if (!c) return;
    const typeSel = document.getElementById('vizChartType');
    const xSel = document.getElementById('vizXAxis');
    const ySel = document.getElementById('vizYAxis');
    const aggSel = document.getElementById('vizAgg');
    const titleInput = document.getElementById('vizTitle');
    if (typeSel) typeSel.value = c.type;
    if (xSel) xSel.value = c.x;
    if (ySel) ySel.value = c.y;
    if (aggSel) aggSel.value = c.agg || 'sum';
    if (titleInput) titleInput.value = c.title;
    onVizChartTypeChange();
    showToast(`Loaded '${c.title}' into Chart Builder`);
}

function addVizBoardChartToReport(idx) {
    const c = AppState.vizBoard?.[idx];
    if (!c) return;
    const clone = JSON.parse(JSON.stringify(c));
    clone.id = 'chart_' + Date.now() + '_' + idx;
    AppState.charts.push(clone);
    updateDatasetCard();
    if (typeof renderReportPage === 'function') renderReportPage();
    showToast(`Added '${clone.title}' to Report (${AppState.charts.length} charts)`);
}

function addAllVizBoardToReport() {
    const board = AppState.vizBoard || [];
    if (!board.length) return;
    board.forEach((c, idx) => {
        const clone = JSON.parse(JSON.stringify(c));
        clone.id = 'chart_' + Date.now() + '_' + idx;
        AppState.charts.push(clone);
    });
    updateDatasetCard();
    if (typeof renderReportPage === 'function') renderReportPage();
    showToast(`Added ${board.length} chart(s) to Report`);
}

function downloadVizData() {
    if (!AppState.currentVizData) return;
    const { chartData, xCol, yCol, agg, title } = AppState.currentVizData;
    let csv = `"${xCol}","${agg}(${yCol})"\n`;
    chartData.labels.forEach((l, i) => {
        csv += `"${l}",${chartData.values[i]}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/\s+/g, '_')}.csv`;
    a.click();
    showToast('Chart data exported as CSV');
}

function downloadVizImage() {
    const canvas = document.getElementById('vizCanvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${AppState.currentVizData?.title || 'chart'}.png`;
    a.click();
    showToast('Chart exported as PNG image');
}
