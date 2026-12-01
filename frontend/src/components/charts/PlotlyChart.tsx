import React, { useEffect, useMemo, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export interface PlotlyChartProps {
  data?: any[];
  layout?: Record<string, any>;
  figure?: { data?: any[]; layout?: Record<string, any> } | null;
  height?: number;
  className?: string;
  onClickPoint?: (point: any) => void;
}

export const PlotlyChart: React.FC<PlotlyChartProps> = React.memo(
  ({ data, layout, figure, height = 380, className, onClickPoint }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const { isDark } = useTheme();

    const traces = useMemo(() => {
      if (data && data.length > 0) return data;
      if (figure?.data && figure.data.length > 0) return figure.data;
      return [];
    }, [data, figure]);

    const rawLayout = useMemo(() => {
      return layout || figure?.layout || {};
    }, [layout, figure]);

    const themedLayout = useMemo(() => {
      const textColor = isDark ? "#cbd5e1" : "#334155";
      const gridColor = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(15, 23, 42, 0.07)";
      const zeroColor = isDark ? "rgba(148, 163, 184, 0.24)" : "rgba(15, 23, 42, 0.16)";

      const next: Record<string, any> = {
        ...rawLayout,
        height,
        autosize: true,
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        font: {
          family: "Geist, ui-sans-serif, system-ui, sans-serif",
          size: 11,
          color: textColor,
          ...(rawLayout.font || {}),
        },
        margin: rawLayout.margin || { t: 44, r: 22, b: 48, l: 54 },
        hoverlabel: {
          bgcolor: isDark ? "#0f172a" : "#ffffff",
          bordercolor: isDark ? "#334155" : "#cbd5e1",
          font: { color: isDark ? "#f8fafc" : "#0f172a", size: 11 },
        },
      };

      if (rawLayout.title) {
        next.title =
          typeof rawLayout.title === "string"
            ? {
                text: rawLayout.title,
                font: { size: 13, color: isDark ? "#f1f5f9" : "#0f172a" },
                x: 0.02,
              }
            : {
                ...rawLayout.title,
                font: {
                  size: 13,
                  color: isDark ? "#f1f5f9" : "#0f172a",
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
          font: { color: isDark ? "#e2e8f0" : "#1e293b", ...(ann.font || {}) },
        }));
      }

      return next;
    }, [rawLayout, height, isDark]);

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
