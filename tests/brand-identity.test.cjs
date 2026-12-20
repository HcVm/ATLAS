const test = require("node:test")
const assert = require("node:assert/strict")
const { existsSync, readFileSync } = require("node:fs")

test("Identidad de marca ATLAS (Sobrio Ejecutivo) está configurada sin referencias legacy", () => {
  assert.equal(existsSync("components/brand/atlas-logo.tsx"), true)
  assert.equal(existsSync("app/icon.svg"), true)

  const layout = readFileSync("app/layout.tsx", "utf8")
  assert.match(layout, /Plus_Jakarta_Sans/)
  assert.match(layout, /JetBrains_Mono/)
  assert.match(layout, /ATLAS — Plataforma Operativa y ERP Empresarial/)
  assert.doesNotMatch(layout, /Héctor Vega|GmKO/)

  const home = readFileSync("app/page.tsx", "utf8")
  const login = readFileSync("app/login/login-page-client.tsx", "utf8")
  for (const content of [home, login]) {
    assert.doesNotMatch(content, /\b(AGLE|ARM|GALUR|GMC|AMCO)\b/)
    assert.doesNotMatch(content, /COMPANY_DOMAINS|CompanyLogos|ParticlesBackground/)
    assert.match(content, /AtlasLogo/)
  }

  const shell = readFileSync("app/(dashboard)/dashboard-layout-client.tsx", "utf8")
  assert.doesNotMatch(shell, /Sistema de Seguimiento de Documentos|>SSD</)
  assert.match(shell, /resolveModuleTitle/)

  const sidebar = readFileSync("components/layout/app-sidebar.tsx", "utf8")
  assert.match(sidebar, /AtlasLogo/)
  assert.doesNotMatch(sidebar, /atlas-logo-white\.png|Enterprise Edition/)
})
