import type { Action } from "./types";

/**
 * `xlsx` is a large dependency and most visitors never click Export, so it is
 * loaded on demand instead of shipping in the page's initial JS.
 */
export async function exportActionsToExcel(actions: Action[], filename = "action-tracker.xlsx") {
  const XLSX = await import("xlsx");
  const rows = actions.map((a) => ({
    Title: a.title,
    Description: a.description,
    Owner: a.owner,
    Project: a.project_name,
    Category: a.category,
    "Due Date": a.due_date ?? "",
    Priority: a.priority,
    Status: a.status,
    Comments: a.comments,
    "Updated At": a.updated_at ? a.updated_at.slice(0, 10) : "",
    "Created At": a.created_at ? a.created_at.slice(0, 10) : "",
  }));

  const ws = XLSX.utils.json_to_sheet(rows);

  // Set column widths
  ws["!cols"] = [
    { wch: 36 }, // Title
    { wch: 48 }, // Description
    { wch: 14 }, // Owner
    { wch: 20 }, // Project
    { wch: 14 }, // Category
    { wch: 12 }, // Due Date
    { wch: 10 }, // Priority
    { wch: 14 }, // Status
    { wch: 40 }, // Comments
    { wch: 12 }, // Updated At
    { wch: 12 }, // Created At
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Actions");
  XLSX.writeFile(wb, filename);
}
