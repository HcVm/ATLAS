const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { randomBytes } = require("node:crypto")
const { load } = require("./phase2-fixtures.cjs")

const repoRoot = path.resolve(__dirname, "..")
const config = load("lib/company-config.ts")

test("Valida RUC peruano (11 dígitos) y dígito verificador SUNAT", () => {
  // RUCs públicos conocidos válidos según Módulo 11 de SUNAT
  assert.equal(config.validatePeruvianRuc("20131373237"), true)
  assert.equal(config.validateSunatRucChecksum("20131373237"), true) // MINSA
  assert.equal(config.validateSunatRucChecksum("20131257750"), true) // EsSalud
  assert.equal(config.validateSunatRucChecksum("20148092282"), true) // UNMSM

  // Longitud o formato inválidos
  assert.equal(config.validatePeruvianRuc("12345"), false)
  assert.equal(config.validatePeruvianRuc("2013137323A"), false)
  assert.equal(config.validateSunatRucChecksum("20131373230"), false)
  assert.equal(config.validateSunatRucChecksum("99131373237"), false)
})

test("Valida CCI peruano de 20 dígitos con o sin guiones", () => {
  assert.equal(config.validatePeruvianCci("002-191000000000000-51"), true)
  assert.equal(config.validatePeruvianCci("00219100000000000051"), true)
  assert.equal(config.validatePeruvianCci("002-19100"), false)
  assert.equal(config.validatePeruvianCci("0021910000000000005X"), false)
})

test("Resuelve prefijos documentales dinámicamente para cualquier empresa en Perú", () => {
  assert.equal(config.normalizeCompanyCode("and-01", "Andes Corp"), "AND01")
  assert.equal(config.normalizeCompanyCode("", ""), "EMP")
  assert.equal(config.resolveDocumentPrefix("quotation", "AND"), "COT-AND")
  assert.equal(config.resolveDocumentPrefix("sale", "AND"), "VEN-AND")
  assert.equal(config.resolveDocumentPrefix("warranty", "AND"), "GAR-AND")
  assert.equal(config.resolveDocumentPrefix("reseller_warranty", "AND"), "PROV-AND-GAR")
  assert.equal(config.resolveDocumentPrefix("presentation", "AND"), "CARTA-AND")
  assert.equal(config.resolveDocumentPrefix("presentation", "AND", "cpr-and!"), "CPR-AND")
})

test("Detecta y normaliza marcas monitoreadas dinámicas y asigna colores estables", () => {
  const brands = ["ANDES TECH", "SOLARIS PERU"]
  const aliases = { "SOLARIS PERU": ["SOLARIS-PE"] }
  const patterns = config.buildBrandSearchPatterns(brands, aliases)

  assert.equal(patterns.get("MARCA: ANDES TECH"), "ANDES TECH")
  assert.equal(patterns.get("ANDESTECH"), "ANDES TECH")
  assert.equal(patterns.get("SOLARIS-PE"), "SOLARIS PERU")

  assert.deepEqual(config.detectMonitoredBrands("Producto MARCA: ANDES TECH pro", brands, aliases), ["ANDES TECH"])
  assert.deepEqual(config.detectMonitoredBrands("Equipo SOLARIS-PE", brands, aliases), ["SOLARIS PERU"])
  assert.deepEqual(config.detectMonitoredBrands("Otra marca", brands, aliases), [])

  assert.equal(config.normalizeMonitoredBrand("marca: solaris-pe", brands, aliases), "SOLARIS PERU")
  assert.equal(config.getBrandBadgeClass("ANDES TECH"), config.getBrandBadgeClass("andes tech"))
})

test("Genera contraseñas temporales criptográficamente seguras sin mapeos fijos", () => {
  const p1 = config.generateTemporaryPassword("INCA", (n) => new Uint8Array(randomBytes(n)))
  const p2 = config.generateTemporaryPassword("INCA", (n) => new Uint8Array(randomBytes(n)))

  assert.match(p1, /^INCA-.{20}$/)
  assert.notEqual(p1, p2)
  assert.match(p1, /[A-Z]/)
  assert.match(p1, /[a-z]/)
  assert.match(p1, /[0-9]/)
  assert.match(p1, /[!@#$]/)
})

test("Convierte perfil operativo a BankingInfo solo cuando existen datos configurados", () => {
  const empty = config.mergeCompanyOperationalProfile({ id: "c1", code: "EMP", name: "Empresa Demo S.A.C." }, null)
  assert.equal(config.profileToBankingInfo(empty), null)

  const filled = config.mergeCompanyOperationalProfile(
    { id: "c1", code: "EMP", name: "Empresa Demo S.A.C.", address: "Av. Javier Prado 100, Lima" },
    {
      bank_name: "BBVA",
      bank_account_type: "CORRIENTE",
      bank_account_number: "0011-0123-0100000000",
      bank_cci: "01112300010000000001",
      detraction_account: "00-000-123456",
      phone: "(01) 555-0100",
      contact_emails: ["ventas@demo.pe"],
    },
  )
  const banking = config.profileToBankingInfo(filled)
  assert.equal(banking.bankAccount.bank, "BBVA")
  assert.equal(banking.detractionAccount.accountNumber, "00-000-123456")
  assert.deepEqual(banking.contactInfo.email, ["ventas@demo.pe"])
})

test("Guardia de regresión: cero referencias legacy de empresas, marcas, cuentas o firmas en el código", () => {
  const forbidden =
    /\b(AGLE|GALUR|AMCO|GMC|WORLDLIFE|HOPELIFE|HOPE\s+LIFE|VALHALLA|ZEUS|AGLEPREDPASS|ARMPREDPASS|GALURPREDPASS|AMCOPREDPASS|GMCPREDPASS)\b|20608878701|20603052243|191-9905265|191-9864057|191-70831800|191-38640570|748-3677|748\s+2242|agleperuvianc|armcorporations|galurbc|agpcdocs|atlasdoc|firma-milagros|wa\.link\/vttglf|wa\.link\/zecmno/i

  const roots = ["app", "components", "lib"]
  const hits = []

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (/\.(ts|tsx|js|mjs|cjs)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8")
        const match = content.match(forbidden)
        if (match) {
          hits.push(`${path.relative(repoRoot, full)} -> ${match[0]}`)
        }
      }
    }
  }

  for (const r of roots) {
    walk(path.join(repoRoot, r))
  }

  assert.deepEqual(hits, [], `Se encontraron referencias legacy:\n${hits.join("\n")}`)
})

test("Contraseñas nuevas por puntos de código y bytes UTF-8", () => {
  const { passwordError } = load("lib/password-policy.ts")
  for (const weak of ["12345678901234", "🧩".repeat(7) + "abcde", " ".repeat(15), "abc".repeat(5), "Password123456789", "🌊".repeat(18) + "!"]) {
    assert.ok(passwordError(weak))
  }
  assert.equal(passwordError("Sol violeta 147"), null)
  assert.equal(passwordError("🌊".repeat(17) + "abCD"), null)
  assert.equal(passwordError(config.generateTemporaryPassword("DM2")), null)
})
