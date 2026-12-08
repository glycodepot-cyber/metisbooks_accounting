import React, { useMemo } from "react";
const ReactFlow = ({ children, nodes = [] }) => (
  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-3">
    {nodes.map((node) => (
      <div key={node.id} className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-xs border border-slate-200">
        <p className="font-semibold text-xs">{node.data?.label || node.id}</p>
        <p className="text-xs text-slate-500">{node.data?.description}</p>
      </div>
    ))}
    {children}
  </div>
);
const Background = () => null;
const Controls = () => null;
const Handle = () => null;
const Position = { Top: "top", Bottom: "bottom", Left: "left", Right: "right" };
const MarkerType = { ArrowClosed: "arrowclosed" };
import { Zap, GitBranch, ShieldCheck, Play, Bell, Clock } from "lucide-react";

const NODE_STYLE_MAP = {
  trigger: {
    badge: "bg-indigo-600 text-white",
    border: "border-indigo-300 dark:border-indigo-700",
    Icon: Zap,
  },
  condition: {
    badge: "bg-amber-500 text-white",
    border: "border-amber-300 dark:border-amber-700",
    Icon: GitBranch,
  },
  approval: {
    badge: "bg-emerald-600 text-white",
    border: "border-emerald-300 dark:border-emerald-700",
    Icon: ShieldCheck,
  },
  notification: {
    badge: "bg-sky-600 text-white",
    border: "border-sky-300 dark:border-sky-700",
    Icon: Bell,
  },
  action: {
    badge: "bg-violet-600 text-white",
    border: "border-violet-300 dark:border-violet-700",
    Icon: Play,
  },
};

const StudioFlowNode = ({ data }) => {
  const conf = NODE_STYLE_MAP[data.nodeType] || NODE_STYLE_MAP.action;
  const Icon = conf.Icon;

  return (
    <div
      className={`w-64 rounded-xl border-2 ${conf.border} bg-white dark:bg-slate-900 p-3 shadow-md`}
    >
      <Handle type="target" position={Position.Top} className="!bg-slate-400" />
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${conf.badge}`}
        >
          <Icon size={10} />
          {data.nodeType}
        </span>
        {data.slaHours ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Clock size={10} />
            {data.slaHours}h SLA
          </span>
        ) : null}
      </div>
      <div className="text-xs font-bold text-slate-900 dark:text-white">
        {data.label}
      </div>
      {data.roleOrModule && (
        <div className="mt-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
          {data.roleOrModule}
        </div>
      )}
      {data.description && (
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
          {data.description}
        </p>
      )}
      <Handle type="source" position={Position.Bottom} className="!bg-indigo-500" />
    </div>
  );
};

const nodeTypes = { studioNode: StudioFlowNode };

const WorkflowGraphWidget = ({ widget, onQuickPrompt }) => {
  const { flowNodes, flowEdges } = useMemo(() => {
    const rawNodes = Array.isArray(widget?.nodes) ? widget.nodes : [];
    const rawEdges = Array.isArray(widget?.edges) ? widget.edges : [];

    const nodes = rawNodes.map((n, idx) => ({
      id: String(n.id || `node_${idx + 1}`),
      type: "studioNode",
      position: {
        x: idx % 2 === 0 ? 120 : 320,
        y: idx * 145 + 24,
      },
      data: {
        label: n.label || `Step ${idx + 1}`,
        nodeType: n.nodeType || (idx === 0 ? "trigger" : "action"),
        roleOrModule: n.roleOrModule || "",
        description: n.description || "",
        slaHours: n.slaHours,
      },
    }));

    let edges = rawEdges
      .filter((e) => e.source && e.target)
      .map((e, idx) => ({
        id: e.id || `e_${idx}`,
        source: String(e.source),
        target: String(e.target),
        label: e.label || "",
        animated: true,
        style: { stroke: "#6366f1", strokeWidth: 2 },
        markerEnd: { type: MarkerType.ArrowClosed, color: "#6366f1" },
      }));

    if (edges.length === 0 && nodes.length > 1) {
      edges = nodes.slice(0, -1).map((n, idx) => ({
        id: `auto_edge_${idx}`,
        source: n.id,
        target: nodes[idx + 1].id,
        animated: true,
        style: { stroke: "#6366f1", strokeWidth: 2 },
        markerEnd: { type: MarkerType.ArrowClosed, color: "#6366f1" },
      }));
    }

    return { flowNodes: nodes, flowEdges: edges };
  }, [widget?.nodes, widget?.edges]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            {widget.title || "ERP Automation & Approval Workflow"}
          </h4>
          {widget.subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {widget.subtitle}
            </p>
          )}
        </div>
        {onQuickPrompt && (
          <button
            type="button"
            onClick={() =>
              onQuickPrompt(
                `Stage this "${widget.title || "Workflow"}" as an active Lyntell automation workflow for confirmation.`,
              )
            }
            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition"
          >
            Deploy to Lyntell Workflows
          </button>
        )}
      </div>

      <div className="h-[420px] w-full bg-slate-50/70 dark:bg-slate-950/60">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={18} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
};

export default WorkflowGraphWidget;

