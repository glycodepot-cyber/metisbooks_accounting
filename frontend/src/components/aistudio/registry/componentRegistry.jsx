import KpiGridWidget from "../widgets/KpiGridWidget";
import ChartWidget from "../widgets/ChartWidget";
import DataTableWidget from "../widgets/DataTableWidget";
import FormWidget from "../widgets/FormWidget";
import WorkflowGraphWidget from "../widgets/WorkflowGraphWidget";
import {
  ReportSectionWidget,
  CalloutWidget,
  ChecklistWidget,
} from "../widgets/ReportSectionWidget";
import ImageGalleryWidget from "../widgets/ImageGalleryWidget";

/**
 * Central Lyntell AI Studio Reusable Component Registry.
 * Maps validated JSON schema `widgetType` keys to React components.
 */
export const STUDIO_WIDGET_REGISTRY = Object.freeze({
  kpi_grid: KpiGridWidget,
  chart: ChartWidget,
  data_table: DataTableWidget,
  form: FormWidget,
  workflow_graph: WorkflowGraphWidget,
  report_section: ReportSectionWidget,
  callout: CalloutWidget,
  checklist: ChecklistWidget,
  image_gallery: ImageGalleryWidget,
});

export function resolveRegisteredWidget(widgetType) {
  return STUDIO_WIDGET_REGISTRY[widgetType] || null;
}

