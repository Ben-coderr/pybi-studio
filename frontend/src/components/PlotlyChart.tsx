import React, { useEffect, useRef } from "react";
// @ts-ignore
import Plotly from "plotly.js-dist-min";

export interface PlotlyChartProps {
  plotlyJson: any;
  height?: number | string;
  className?: string;
}

export function PlotlyChart({ plotlyJson, height = 360, className = "" }: PlotlyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || !plotlyJson) return;

    const data = plotlyJson.data || [];
    const layout = {
      ...(plotlyJson.layout || {}),
      autosize: true,
      margin: { l: 40, r: 20, t: 40, b: 40, ...(plotlyJson.layout?.margin || {}) },
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: {
        family: "Geist, Inter, system-ui, sans-serif",
        size: 11,
        color: "#71717a",
      },
      title: plotlyJson.layout?.title
        ? {
            text:
              typeof plotlyJson.layout.title === "string"
                ? plotlyJson.layout.title
                : plotlyJson.layout.title.text || "",
            font: {
              family: "Geist, Inter, system-ui, sans-serif",
              size: 13,
              color: "#18181b",
            },
          }
        : undefined,
    };

    const config = {
      responsive: true,
      displayModeBar: true,
      displaylogo: false,
      modeBarButtonsToRemove: ["lasso2d", "select2d"],
    };

    Plotly.react(containerRef.current, data, layout, config);

    const handleResize = () => {
      if (containerRef.current) {
        Plotly.Plots.resize(containerRef.current);
      }
    };

    window.addEventListener("resize", handleResize);
    const resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(containerRef.current);

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver.disconnect();
      if (containerRef.current) {
        Plotly.purge(containerRef.current);
      }
    };
  }, [plotlyJson]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%" }}
      className={`min-h-[200px] w-full ${className}`}
    />
  );
}
