import React, { useEffect, useMemo, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import { CHART_PALETTE_DARK, CHART_PALETTE_LIGHT, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface PlotlyChartProps {
  data?: any[];
  layout?: Record<string, any>;
  figure?: { data?: any[]; layout?: Record<string, any> } | null;
  height?: number;
  className?: string;
  /** Charts live in cards that already show a heading, so Plotly's own title is off by default. */
  showTitle?: boolean;
  onClickPoint?: (point: any) => void;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = React.memo(
  ({ data, layout, figure, height = 380, className, onClickPoint, showTitle = false }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const { isDark } = useTheme();

    // Figures are built in Python with the light-mode brand palette; in dark mode each
    // colour is swapped for its re-stepped dark version (same hue, readable on dark).
    const traces = useMemo(() => {
      const src = data && data.length > 0 ? data : figure?.data && figure.data.length > 0 ? figure.data : [];
      if (!isDark) return src;
      const swap = new Map(CHART_PALETTE_LIGHT.map((c, i) => [c.toLowerCase(), CHART_PALETTE_DARK[i]]));
      const recolor = (v: any): any =>
        typeof v === "string" ? swap.get(v.toLowerCase()) ?? v : Array.isArray(v) ? v.map(recolor) : v;
      return src.map((t: any) => ({
        ...t,
        ...(t.marker?.color !== undefined ? { marker: { ...t.marker, color: recolor(t.marker.color) } } : {}),
        ...(t.line?.color !== undefined ? { line: { ...t.line, color: recolor(t.line.color) } } : {}),
      }));
    }, [data, figure, isDark]);

    const rawLayout = useMemo(() => {
      return layout || figure?.layout || {};
    }, [layout, figure]);

    const themedLayout = useMemo(() => {
      const textColor = isDark ? "#b7bec7" : "#4a5361";
      const titleColor = isDark ? "#e8e6e1" : "#1c2430";
      const gridColor = isDark ? "rgba(232, 230, 225, 0.08)" : "rgba(28, 36, 48, 0.07)";
      const zeroColor = isDark ? "rgba(232, 230, 225, 0.22)" : "rgba(28, 36, 48, 0.2)";

      const next: Record<string, any> = {
        ...rawLayout,
        height,
        autosize: true,
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        font: {
          family: "Inter, ui-sans-serif, system-ui, sans-serif",
          size: 11,
          color: textColor,
          ...(rawLayout.font || {}),
        },
        margin: showTitle ? rawLayout.margin || { t: 44, r: 22, b: 48, l: 54 } : { t: 16, r: 22, b: 48, l: 54 },
        hoverlabel: {
          bgcolor: isDark ? "#1b222c" : "#fffdf9",
          bordercolor: isDark ? "#2b3440" : "#e4dfd5",
          font: { color: titleColor, size: 11 },
        },
      };
      if (!showTitle) delete next.title;

      if (showTitle && rawLayout.title) {
        next.title =
          typeof rawLayout.title === "string"
            ? {
                text: rawLayout.title,
                font: { size: 13, color: titleColor },
                x: 0.02,
              }
            : {
                ...rawLayout.title,
                font: {
                  size: 13,
                  color: titleColor,
                  ...(rawLayout.title.font || {}),
                },
              };
      }

      const mergeAxis = (axis: any) =>
        axis
          ? {
              ...axis,
              gridcolor: gridColor,
              zerolinecolor: zeroColor,
              tickfont: { size: 10.5, color: textColor, ...(axis.tickfont || {}) },
            }
          : { gridcolor: gridColor, zerolinecolor: zeroColor, tickfont: { size: 10.5, color: textColor } };

      next.xaxis = mergeAxis(rawLayout.xaxis);
      next.yaxis = mergeAxis(rawLayout.yaxis);
      if (rawLayout.yaxis2) {
        next.yaxis2 = { ...rawLayout.yaxis2, tickfont: { size: 10.5, color: textColor } };
      }

      if (rawLayout.legend) {
        next.legend = {
          ...rawLayout.legend,
          font: { size: 10.5, color: textColor, ...(rawLayout.legend.font || {}) },
        };
      }

      if (Array.isArray(rawLayout.annotations)) {
        next.annotations = rawLayout.annotations.map((ann: any) => ({
          ...ann,
          font: { color: titleColor, ...(ann.font || {}) },
        }));
      }

      return next;
    }, [rawLayout, height, isDark, showTitle]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      Plotly.react(el, traces, themedLayout, {
        responsive: true,
        displayModeBar: "hover",
        displaylogo: false,
        modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
      });

      if (onClickPoint) {
        (el as any).on?.("plotly_click", (evt: any) => {
          if (evt?.points?.length) {
            onClickPoint(evt.points[0]);
          }
        });
      }

      const ro = new ResizeObserver(() => {
        if (el) {
          Plotly.Plots.resize(el);
        }
      });
      ro.observe(el);

      return () => {
        ro.disconnect();
      };
    }, [traces, themedLayout, onClickPoint]);

    useEffect(() => {
      const el = containerRef.current;
      return () => {
        if (el) {
          Plotly.purge(el);
        }
      };
    }, []);

    return (
      <div
        ref={containerRef}
        className={cn("w-full overflow-hidden", className)}
        style={{ minHeight: `${height}px` }}
      />
    );
  }
);

PlotlyChart.displayName = "PlotlyChart";
