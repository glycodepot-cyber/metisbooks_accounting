import React, { useState, useMemo } from "react";

const ChartJS = { register: () => {} };
const CategoryScale = {};
const LinearScale = {};
const RadialLinearScale = {};
const PointElement = {};
const LineElement = {};
const BarElement = {};
const ArcElement = {};
const Filler = {};
const Tooltip = {};
const Legend = {};

const FallbackChart = ({ data }) => (
  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg text-xs space-y-2">
    <p className="font-semibold text-slate-700 dark:text-slate-200">Chart Preview</p>
    {data?.datasets?.[0]?.data?.map((val, idx) => (
      <div key={idx} className="flex justify-between border-b pb-1">
        <span>{data?.labels?.[idx] || `Item ${idx + 1}`}</span>
        <span className="font-mono font-medium">{val}</span>
      </div>
    ))}
  </div>
);

const Bar = FallbackChart;
const Line = FallbackChart;
const Doughnut = FallbackChart;
const Pie = FallbackChart;
const Radar = FallbackChart;

ChartJS.register(
  CategoryScale,
  LinearScale,
  RadialLinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
);

const PALETTE = [
  "#4f46e5", // indigo-600
  "#059669", // emerald-600
  "#d97706", // amber-600
  "#e11d48", // rose-600
  "#0284c7", // sky-600
  "#7c3aed", // violet-600
  "#0d9488", // teal-600
  "#ea580c", // orange-600
];

const ChartWidget = ({ widget }) => {
  const [activeChartType, setActiveChartType] = useState(
    widget?.chartType || "bar",
  );

  const labels = useMemo(
    () => (Array.isArray(widget?.labels) ? widget.labels : []),
    [widget?.labels],
  );
  const rawDatasets = useMemo(
    () => (Array.isArray(widget?.datasets) ? widget.datasets : []),
    [widget?.datasets],
  );

  const isRadialOrArc = ["pie", "doughnut"].includes(activeChartType);

  const chartData = useMemo(() => {
    return {
      labels,
      datasets: rawDatasets.map((ds, idx) => {
        const baseColor = ds.color && ds.color.startsWith("#") ? ds.color : PALETTE[idx % PALETTE.length];
        if (isRadialOrArc) {
          return {
            label: ds.label || `Series ${idx + 1}`,
            data: ds.data || [],
            backgroundColor: labels.map((_, i) => PALETTE[i % PALETTE.length]),
            borderWidth: 2,
            borderColor: "#ffffff",
          };
        }
        return {
          label: ds.label || `Series ${idx + 1}`,
          data: ds.data || [],
          backgroundColor:
            activeChartType === "line" ? `${baseColor}22` : `${baseColor}cc`,
          borderColor: baseColor,
          borderWidth: 2,
          borderRadius: activeChartType === "bar" || activeChartType === "horizontalBar" ? 6 : 0,
          tension: 0.35,
          fill: activeChartType === "line",
        };
      }),
    };
  }, [labels, rawDatasets, activeChartType, isRadialOrArc]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: activeChartType === "horizontalBar" ? "y" : "x",
      plugins: {
        legend: {
          position: "top",
          labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } },
        },
      },
      scales: isRadialOrArc || activeChartType === "radar"
        ? undefined
        : {
            x: { grid: { display: false }, ticks: { font: { size: 11 } } },
            y: { beginAtZero: true, ticks: { font: { size: 11 } } },
          },
    }),
    [activeChartType, isRadialOrArc],
  );

  const renderChart = () => {
    switch (activeChartType) {
      case "line":
        return <Line data={chartData} options={options} />;
      case "doughnut":
        return <Doughnut data={chartData} options={options} />;
      case "pie":
        return <Pie data={chartData} options={options} />;
      case "radar":
        return <Radar data={chartData} options={options} />;
      case "horizontalBar":
      case "bar":
      default:
        return <Bar data={chartData} options={options} />;
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          {widget.title && (
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              {widget.title}
            </h4>
          )}
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {widget.subtitle}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-[11px]">
          {[
            { id: "bar", label: "Bar" },
            { id: "line", label: "Line" },
            { id: "doughnut", label: "Donut" },
            { id: "pie", label: "Pie" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setActiveChartType(opt.id)}
              className={`px-2 py-1 rounded-md font-medium transition ${
                activeChartType === opt.id
                  ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-72 w-full">{renderChart()}</div>
    </div>
  );
};

export default ChartWidget;

