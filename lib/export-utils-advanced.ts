import { downloadWorkbook } from "./spreadsheet"

export interface ExportData {
  [key: string]: any
}

export interface ExportOptions {
  filename: string
  sheetName?: string
  headers?: { [key: string]: string }
}

export interface AdvancedExportOptions extends ExportOptions {
  autoFilter?: boolean
  freezePane?: boolean
  columnWidths?: number[]
}

/**
 * Enhanced Excel export with advanced formatting, filters, and freeze panes
 */
export const exportToExcelAdvanced = (data: ExportData[], options: AdvancedExportOptions) => {
  try {
    downloadWorkbook(
      [
        {
          name: options.sheetName || "Datos",
          rows: data,
          headers: options.headers,
          columnWidths: options.columnWidths,
          autoFilter: options.autoFilter !== false,
          freezeHeader: options.freezePane !== false,
          styled: true,
        },
      ],
      options.filename,
    )

    return true
  } catch (error) {
    console.error("Error exporting to Excel Advanced:", error)
    return false
  }
}

/**
 * Export complex report with multiple sheets
 */
export const exportToExcelMultiSheet = (
  sheets: Array<{
    name: string
    data: ExportData[]
    headers?: { [key: string]: string }
  }>,
  filename: string,
) => {
  try {
    downloadWorkbook(
      sheets.map(({ name, data, headers }) => ({
        name,
        rows: data,
        headers,
        autoFilter: true,
        freezeHeader: true,
        styled: true,
      })),
      filename,
    )
    return true
  } catch (error) {
    console.error("Error exporting to Excel Multi-Sheet:", error)
    return false
  }
}
