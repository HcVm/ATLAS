import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate"

export interface SpreadsheetSheet {
  name: string
  rows: Record<string, unknown>[]
  headers?: Record<string, string>
  columnWidths?: number[]
  autoFilter?: boolean
  freezeHeader?: boolean
  styled?: boolean
}

const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const MAX_ZIP_ENTRIES = 200
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024

function toUint8Array(input: ArrayBuffer | Uint8Array): Uint8Array {
  return input instanceof Uint8Array ? input : new Uint8Array(input)
}

function startsWithBytes(data: Uint8Array, magic: number[]): boolean {
  if (data.length < magic.length) return false
  for (let i = 0; i < magic.length; i++) {
    if (data[i] !== magic[i]) return false
  }
  return true
}

function decodeXmlEntities(text: string): string {
  if (!text.includes("&")) return text
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ""
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ""
    })
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
}

function escapeXml(value: string): string {
  return value
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

export function excelSerialToIsoDate(serial: number): string {
  if (!Number.isFinite(serial)) return "2000-01-01"
  const days = Math.floor(serial)
  if (days === 60) return "1900-02-29"
  const baseMs = days >= 61 ? Date.UTC(1899, 11, 30) : Date.UTC(1899, 11, 31)
  const date = new Date(baseMs + days * 86_400_000)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, "0")
  const d = String(date.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function columnLettersToIndex(letters: string): number {
  let index = 0
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i)
    if (code >= 65 && code <= 90) index = index * 26 + (code - 64)
    else if (code >= 97 && code <= 122) index = index * 26 + (code - 96)
  }
  return index - 1
}

function indexToColumnLetters(index: number): string {
  let n = index + 1
  let result = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    n = Math.floor((n - 1) / 26)
  }
  return result
}

function getXmlAttr(attrs: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const match = attrs.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*"([^"]*)"`, "i"))
  if (match) return decodeXmlEntities(match[1])
  const single = attrs.match(new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*'([^']*)'`, "i"))
  return single ? decodeXmlEntities(single[1]) : undefined
}

function extractTextNodes(xml: string): string {
  let output = ""
  const re = /<(?:[a-zA-Z0-9_]+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?t>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(xml)) !== null) {
    output += decodeXmlEntities(match[1])
  }
  return output
}

function parseSharedStrings(xml: string): string[] {
  const values: string[] = []
  const re = /<(?:[a-zA-Z0-9_]+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?si>/g
  let match: RegExpExecArray | null
  while ((match = re.exec(xml)) !== null) {
    values.push(extractTextNodes(match[1]))
  }
  return values
}

function normalizeZipEntryPath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+/, "")
}

function resolveFirstSheetPath(files: Record<string, Uint8Array>): string {
  const fallback =
    Object.keys(files).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(normalizeZipEntryPath(k))) ||
    "xl/worksheets/sheet1.xml"

  const wbBytes = files["xl/workbook.xml"]
  const relsBytes = files["xl/_rels/workbook.xml.rels"]
  if (!wbBytes || !relsBytes) return fallback

  const wbXml = strFromU8(wbBytes)
  const relsXml = strFromU8(relsBytes)

  const sheetMatch = wbXml.match(/<(?:[a-zA-Z0-9_]+:)?sheet\s+([^>]*?)\/?>/)
  if (!sheetMatch) return fallback
  const rId = getXmlAttr(sheetMatch[1], "r:id") || getXmlAttr(sheetMatch[1], "id")
  if (!rId) return fallback

  const relRe = /<Relationship\s+([^>]*?)\/?>/g
  let relMatch: RegExpExecArray | null
  while ((relMatch = relRe.exec(relsXml)) !== null) {
    if (getXmlAttr(relMatch[1], "Id") === rId) {
      const target = getXmlAttr(relMatch[1], "Target")
      if (!target) continue
      const clean = normalizeZipEntryPath(target)
      if (clean.startsWith("xl/")) return clean
      const resolved = normalizeZipEntryPath(`xl/${clean}`)
      if (files[resolved]) return resolved
      if (files[clean]) return clean
    }
  }
  return fallback
}

function parseWorksheetRows(xml: string, sharedStrings: string[]): unknown[][] {
  const rows: unknown[][] = []
  const rowRe = /<(?:[a-zA-Z0-9_]+:)?row\s*([^>]*?)(\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?row>)/g
  let rowMatch: RegExpExecArray | null
  let autoRowIndex = 0

  while ((rowMatch = rowRe.exec(xml)) !== null) {
    const rowAttrs = rowMatch[1] || ""
    const rowNumAttr = getXmlAttr(rowAttrs, "r")
    const rowIndex = rowNumAttr ? Math.max(0, Number.parseInt(rowNumAttr, 10) - 1) : autoRowIndex
    autoRowIndex = rowIndex + 1

    while (rows.length < rowIndex) rows.push([])

    const rowBody = rowMatch[3]
    if (!rowBody) {
      rows[rowIndex] = []
      continue
    }

    const row: unknown[] = []
    const cellRe = /<(?:[a-zA-Z0-9_]+:)?c\s*([^>]*?)(\/>|>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?c>)/g
    let cellMatch: RegExpExecArray | null
    let autoColIndex = 0

    while ((cellMatch = cellRe.exec(rowBody)) !== null) {
      const cellAttrs = cellMatch[1] || ""
      const cellBody = cellMatch[3] || ""
      const refAttr = getXmlAttr(cellAttrs, "r")
      let colIndex = autoColIndex
      if (refAttr) {
        const lettersMatch = refAttr.match(/^([A-Za-z]+)/)
        if (lettersMatch) colIndex = columnLettersToIndex(lettersMatch[1])
      }
      autoColIndex = colIndex + 1

      while (row.length < colIndex) row.push(null)

      if (!cellBody) {
        row[colIndex] = null
        continue
      }

      const type = getXmlAttr(cellAttrs, "t") || ""
      if (type === "inlineStr") {
        row[colIndex] = extractTextNodes(cellBody)
        continue
      }

      const vMatch = cellBody.match(/<(?:[a-zA-Z0-9_]+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?v>/)
      const rawValue = vMatch ? decodeXmlEntities(vMatch[1]) : null
      if (rawValue === null) {
        row[colIndex] = null
      } else if (type === "s") {
        const idx = Number.parseInt(rawValue, 10)
        row[colIndex] = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : ""
      } else if (type === "b") {
        row[colIndex] = rawValue === "1" || rawValue.toLowerCase() === "true"
      } else if (type === "str" || type === "e") {
        row[colIndex] = rawValue
      } else {
        const num = Number(rawValue)
        row[colIndex] = rawValue.trim() !== "" && Number.isFinite(num) ? num : rawValue
      }
    }

    rows[rowIndex] = row
  }

  return rows
}

function detectCsvDelimiter(text: string): "," | ";" {
  let commas = 0
  let semicolons = 0
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') i++
      else inQuotes = !inQuotes
    } else if (!inQuotes) {
      if (ch === "\n" || ch === "\r") break
      if (ch === ",") commas++
      else if (ch === ";") semicolons++
    }
  }
  return semicolons > commas ? ";" : ","
}

function parseCsvRows(text: string): unknown[][] {
  const clean = text.replace(/^\uFEFF/, "")
  if (!clean.trim()) return []
  const delimiter = detectCsvDelimiter(clean)
  const rows: unknown[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ""
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i++
      row.push(field)
      field = ""
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

export function readSpreadsheetRows(input: ArrayBuffer | Uint8Array): unknown[][] {
  const bytes = toUint8Array(input)
  if (bytes.length === 0) return []

  if (startsWithBytes(bytes, OLE2_MAGIC)) {
    throw new Error(
      "El formato antiguo .xls no está soportado por seguridad. Guarda el archivo como .xlsx y vuelve a subirlo.",
    )
  }

  const isZip =
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06])

  if (!isZip) {
    return parseCsvRows(strFromU8(bytes))
  }

  let entryCount = 0
  let totalUncompressed = 0
  const files = unzipSync(bytes, {
    filter(file) {
      entryCount++
      if (entryCount > MAX_ZIP_ENTRIES) {
        throw new Error("El archivo .xlsx contiene demasiadas entradas internas.")
      }
      totalUncompressed += file.originalSize || 0
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error("El archivo .xlsx supera el tamaño máximo descomprimido permitido (150 MB).")
      }
      const p = normalizeZipEntryPath(file.name)
      return (
        p === "xl/workbook.xml" ||
        p === "xl/_rels/workbook.xml.rels" ||
        p === "xl/sharedStrings.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/i.test(p)
      )
    },
  })

  const normalizedFiles: Record<string, Uint8Array> = {}
  for (const [k, v] of Object.entries(files)) {
    normalizedFiles[normalizeZipEntryPath(k)] = v
  }

  const sheetPath = resolveFirstSheetPath(normalizedFiles)
  const sheetBytes = normalizedFiles[sheetPath]
  if (!sheetBytes) {
    throw new Error("No se encontró una hoja de cálculo válida dentro del archivo .xlsx.")
  }

  const sharedStringsBytes = normalizedFiles["xl/sharedStrings.xml"]
  const sharedStrings = sharedStringsBytes ? parseSharedStrings(strFromU8(sharedStringsBytes)) : []

  return parseWorksheetRows(strFromU8(sheetBytes), sharedStrings)
}

export function readSpreadsheetRecords<T = Record<string, unknown>>(input: ArrayBuffer | Uint8Array): T[] {
  const rows = readSpreadsheetRows(input)
  const headerIndex = rows.findIndex((row) =>
    Array.isArray(row) && row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== ""),
  )
  if (headerIndex < 0) return []

  const headers = rows[headerIndex].map((h) => (h === null || h === undefined ? "" : String(h).trim()))
  const records: T[] = []

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i]
    if (!Array.isArray(row)) continue
    let hasValue = false
    const record: Record<string, unknown> = {}
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c]
      if (!key) continue
      const val = row[c]
      if (val !== null && val !== undefined && String(val).trim() !== "") {
        hasValue = true
      }
      if (val !== undefined && val !== null) record[key] = val
    }
    if (hasValue) records.push(record as T)
  }

  return records
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const base = (name || "Datos")
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31) || "Datos"

  let candidate = base
  let suffix = 2
  while (used.has(candidate.toLowerCase())) {
    const tail = ` ${suffix++}`
    candidate = `${base.slice(0, 31 - tail.length)}${tail}`
  }
  used.add(candidate.toLowerCase())
  return candidate
}

function applyHeaders(rows: Record<string, unknown>[], headers?: Record<string, string>): Record<string, unknown>[] {
  if (!headers) return rows
  return rows.map((row) => {
    const mapped: Record<string, unknown> = {}
    for (const key of Object.keys(row)) {
      mapped[headers[key] || key] = row[key]
    }
    return mapped
  })
}

function buildCellXml(ref: string, value: unknown, styleId: number): string {
  const sAttr = styleId > 0 ? ` s="${styleId}"` : ""
  if (value === null || value === undefined || value === "") {
    return `<c r="${ref}"${sAttr}/>`
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}"${sAttr} t="n"><v>${value}</v></c>`
  }
  if (typeof value === "boolean") {
    return `<c r="${ref}"${sAttr} t="b"><v>${value ? 1 : 0}</v></c>`
  }
  const text =
    value instanceof Date
      ? value.toISOString()
      : neutralizeFormula(String(value))
  const safe = escapeXml(text)
  const preserve = /^\s|\s$|\n|\r/.test(text) ? ' xml:space="preserve"' : ""
  return `<c r="${ref}"${sAttr} t="inlineStr"><is><t${preserve}>${safe}</t></is></c>`
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="hair"><color rgb="FFCCCCCC"/></left>
      <right style="hair"><color rgb="FFCCCCCC"/></right>
      <top style="hair"><color rgb="FFCCCCCC"/></top>
      <bottom style="hair"><color rgb="FFCCCCCC"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
}

function buildWorksheetXml(sheet: SpreadsheetSheet): string {
  const processed = applyHeaders(sheet.rows || [], sheet.headers)
  const columnsSet = new Set<string>()
  for (const row of processed) {
    for (const key of Object.keys(row)) columnsSet.add(key)
  }
  const columns = Array.from(columnsSet)
  const styled = sheet.styled !== false
  const freezeHeader = sheet.freezeHeader !== false && columns.length > 0
  const autoFilter = sheet.autoFilter !== false && columns.length > 0

  const colsXml =
    columns.length > 0
      ? `<cols>${columns
          .map((col, idx) => {
            const width = sheet.columnWidths?.[idx] ?? Math.min(60, Math.max(col.length + 2, 15))
            return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
          })
          .join("")}</cols>`
      : ""

  const sheetViewsXml = freezeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`

  const rowXmlParts: string[] = []
  if (columns.length > 0) {
    const headerCells = columns
      .map((col, c) => buildCellXml(`${indexToColumnLetters(c)}1`, col, styled ? 1 : 0))
      .join("")
    rowXmlParts.push(`<row r="1">${headerCells}</row>`)

    for (let r = 0; r < processed.length; r++) {
      const dataRow = processed[r]
      const excelRow = r + 2
      const rowStyle = styled ? (excelRow % 2 === 0 ? 3 : 2) : 0
      const cells = columns
        .map((col, c) => buildCellXml(`${indexToColumnLetters(c)}${excelRow}`, dataRow[col], rowStyle))
        .join("")
      rowXmlParts.push(`<row r="${excelRow}">${cells}</row>`)
    }
  }

  const lastCol = columns.length > 0 ? indexToColumnLetters(columns.length - 1) : "A"
  const lastRow = columns.length > 0 ? Math.max(1, processed.length + 1) : 1
  const autoFilterXml = autoFilter ? `<autoFilter ref="A1:${lastCol}${lastRow}"/>` : ""

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  ${colsXml}
  <sheetData>${rowXmlParts.join("")}</sheetData>
  ${autoFilterXml}
</worksheet>`
}

export function buildWorkbookBytes(sheets: SpreadsheetSheet[]): Uint8Array {
  const safeSheets = sheets.length > 0 ? sheets : [{ name: "Datos", rows: [] }]
  const usedNames = new Set<string>()
  const names = safeSheets.map((s) => sanitizeSheetName(s.name, usedNames))

  const zipEntries: Record<string, Uint8Array> = {}

  const overrides = names
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("")

  zipEntries["[Content_Types].xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${overrides}
</Types>`,
  )

  zipEntries["_rels/.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  )

  const sheetTags = names
    .map((n, i) => `<sheet name="${escapeXml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join("")

  zipEntries["xl/workbook.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags}</sheets>
</workbook>`,
  )

  const sheetRels = names
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("")
  const stylesRelId = names.length + 1

  zipEntries["xl/_rels/workbook.xml.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetRels}
  <Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  )

  zipEntries["xl/styles.xml"] = strToU8(buildStylesXml())

  safeSheets.forEach((sheet, i) => {
    zipEntries[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(buildWorksheetXml(sheet))
  })

  return zipSync(zipEntries, { level: 6 })
}

export function downloadWorkbook(sheets: SpreadsheetSheet[], filename: string): void {
  const bytes = buildWorkbookBytes(sheets)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  const finalName = filename.toLowerCase().endsWith(".xlsx") ? filename : `${filename}.xlsx`
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = finalName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
