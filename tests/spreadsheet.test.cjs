const test = require("node:test")
const assert = require("node:assert/strict")
const { zipSync, strToU8 } = require("fflate")
const { load } = require("./phase2-fixtures.cjs")

const sheet = load("lib/spreadsheet.ts")

test("excelSerialToIsoDate maneja sistema 1900 y fecha límite 1900-02-29", () => {
  assert.equal(sheet.excelSerialToIsoDate(1), "1900-01-01")
  assert.equal(sheet.excelSerialToIsoDate(60), "1900-02-29")
  assert.equal(sheet.excelSerialToIsoDate(45658), "2025-01-01")
  assert.equal(sheet.excelSerialToIsoDate(46377), "2026-12-21")
})

test("round-trip XLSX conserva texto especial, números, booleanos, nulos y neutraliza fórmulas", () => {
  const bytes = sheet.buildWorkbookBytes([
    {
      name: "Resumen: DM1/2026*",
      rows: [
        {
          Producto: 'Monitor 27" & <QHD> ñandú',
          Cantidad: 12,
          Precio: 1499.75,
          Activo: true,
          Inactivo: false,
          Observación: null,
          Formula: "=SUM(A1:A2)",
          AtSign: "@cmd",
        },
        {
          Producto: "Teclado 'mecánico'",
          Cantidad: 0,
          Precio: 250.5,
          Activo: false,
          Inactivo: true,
          Observación: "  con espacios  ",
          Formula: "normal",
          AtSign: "+10",
        },
      ],
      headers: { Producto: "Descripción", Observación: "Notas" },
    },
    {
      name: "Resumen: DM1/2026*",
      rows: [{ Segunda: "ok" }],
    },
  ])

  const records = sheet.readSpreadsheetRecords(bytes)
  assert.equal(records.length, 2)
  assert.equal(records[0]["Descripción"], 'Monitor 27" & <QHD> ñandú')
  assert.equal(records[0].Cantidad, 12)
  assert.equal(records[0].Precio, 1499.75)
  assert.equal(records[0].Activo, true)
  assert.equal(records[0].Inactivo, false)
  assert.equal(records[0].Notas, undefined)
  assert.equal(records[0].Formula, "'=SUM(A1:A2)")
  assert.equal(records[0].AtSign, "'@cmd")

  assert.equal(records[1]["Descripción"], "Teclado 'mecánico'")
  assert.equal(records[1].Cantidad, 0)
  assert.equal(records[1].Precio, 250.5)
  assert.equal(records[1].Notas, "  con espacios  ")
  assert.equal(records[1].AtSign, "'+10")
})

test("readSpreadsheetRows lee sharedStrings enriquecidos, celdas dispersas hasta AA1 y múltiples tipos", () => {
  const xlsx = zipSync({
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Datos" sheetId="1" r:id="rId7"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0"?><Relationships><Relationship Id="rId7" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
    ),
    "xl/sharedStrings.xml": strToU8(
      `<?xml version="1.0"?><sst><si><t>Cabecera</t></si><si><r><t>Texto </t></r><r><t>rico &amp; limpio</t></r></si></sst>`,
    ),
    "xl/worksheets/sheet2.xml": strToU8(
      `<?xml version="1.0"?><worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="D1" t="inlineStr"><is><t>Col D</t></is></c><c r="AA1" t="inlineStr"><is><t>Col AA</t></is></c></row>
        <row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><v>42.5</v></c><c r="C3" t="b"><v>1</v></c><c r="D3" t="str"><v>OK</v></c></row>
      </sheetData></worksheet>`,
    ),
  })

  const rows = sheet.readSpreadsheetRows(xlsx)
  assert.equal(rows.length, 3)
  assert.equal(rows[0][0], "Cabecera")
  assert.equal(rows[0][1], null)
  assert.equal(rows[0][2], null)
  assert.equal(rows[0][3], "Col D")
  assert.equal(rows[0][26], "Col AA")
  assert.deepEqual(rows[1], [])
  assert.deepEqual(rows[2], ["Texto rico & limpio", 42.5, true, "OK"])
})

test("readSpreadsheetRows rechaza archivos OLE2 .xls con mensaje claro", () => {
  const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00])
  assert.throws(() => sheet.readSpreadsheetRows(ole2), /\.xls.*no está soportado/i)
})

test("readSpreadsheetRows parsea CSV con BOM, punto y coma, comillas escapadas y saltos internos", () => {
  const csvText = '\uFEFF"Orden";"Descripción";"Monto"\r\n"OC-1";"Silla ""Ergo""\nAlta";123.45\r\n"OC-2";"Mesa";60'
  const rows = sheet.readSpreadsheetRows(new TextEncoder().encode(csvText))
  assert.deepEqual(rows, [
    ["Orden", "Descripción", "Monto"],
    ["OC-1", 'Silla "Ergo"\nAlta', "123.45"],
    ["OC-2", "Mesa", "60"],
  ])
})

test("buildWorkbookBytes y readSpreadsheetRows manejan 5000 filas sin pérdida", () => {
  const sampleRows = Array.from({ length: 5000 }, (_, i) => ({
    Orden: `OC-${i + 1}`,
    Entidad: `Entidad Demo ${i + 1}`,
    Monto: i + 0.5,
  }))
  const bytes = sheet.buildWorkbookBytes([{ name: "Perú Compras", rows: sampleRows }])
  const parsed = sheet.readSpreadsheetRows(bytes)
  assert.equal(parsed.length, 5001)
  assert.deepEqual(parsed[0], ["Orden", "Entidad", "Monto"])
  assert.deepEqual(parsed[5000], ["OC-5000", "Entidad Demo 5000", 4999.5])
})
