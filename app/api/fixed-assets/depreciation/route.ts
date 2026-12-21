import { type NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"

import type { Database } from "@/lib/database.types"

type LedgerRow = Database["public"]["Tables"]["depreciation_records"]["Row"]
const money = (value: number) => Math.round(value * 100) / 100

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

async function getSupabaseServerClient() {
  const cookieStore = await cookies()

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      get: (name) => cookieStore.get(name)?.value,
      set: () => {},
      remove: () => {},
    },
  })
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function getDaysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365
}

function getDepreciableDaysInMonth(
  acquisitionDate: Date,
  year: number,
  month: number,
): { days: number; isFirstMonth: boolean; totalDaysInMonth: number } {
  const totalDaysInMonth = getDaysInMonth(year, month)
  const acqYear = acquisitionDate.getFullYear()
  const acqMonth = acquisitionDate.getMonth() + 1 // getMonth() es 0-indexed
  const acqDay = acquisitionDate.getDate()



  // Si el año/mes de adquisición es el mismo que el período, calcular días restantes
  if (acqYear === year && acqMonth === month) {
    // Días desde el día de adquisición hasta fin de mes (incluyendo el día de adquisición)
    // Ejemplo: día 22 de agosto (31 días) = 31 - 22 + 1 = 10 días (22,23,24,25,26,27,28,29,30,31)
    const daysRemaining = totalDaysInMonth - acqDay + 1



    return { days: daysRemaining, isFirstMonth: true, totalDaysInMonth }
  }


  return { days: totalDaysInMonth, isFirstMonth: false, totalDaysInMonth }
}

function shouldDepreciateInPeriod(acquisitionDate: Date, year: number, month: number): boolean {
  const periodStart = new Date(year, month - 1, 1) // Primer día del mes del período
  const periodEnd = new Date(year, month, 0) // Último día del mes del período

  // El activo debe haberse adquirido antes o durante el período
  // (no después del último día del mes del período)
  return acquisitionDate <= periodEnd
}

function parseLocalDate(dateString: string): Date {
  // Si es una fecha ISO o string de DB, extraer solo la parte de fecha
  const datePart = dateString.split("T")[0]
  const [year, month, day] = datePart.split("-").map(Number)
  // Crear fecha usando componentes locales (evita conversión UTC)
  return new Date(year, month - 1, day)
}

// Calcular depreciación para un período específico
export async function POST(request: NextRequest) {
  try {
    const supabase = await getSupabaseServerClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const body = await request.json()
    const { company_id, asset_ids, calculation_method, account_id } = body
    const year = Number(body.year)
    const month = Number(body.month)

    if (!company_id || !Number.isInteger(year) || year < 1 || !Number.isInteger(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: "Faltan campos requeridos (company_id, year, month)" }, { status: 400 })
    }

    // Defensa en profundidad: rechazar explícitamente peticiones de otra empresa antes de consultar activos.
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, company_id")
      .eq("id", user.id)
      .maybeSingle()
    if (profile && profile.role !== "admin" && profile.company_id !== company_id) {
      return NextResponse.json({ error: "Acceso denegado a otra empresa" }, { status: 403 })
    }

    // Obtener activos a procesar con información de cuenta
    let assetsQuery = supabase
      .from("fixed_assets")
      .select(`
        id, name, acquisition_date, acquisition_cost, salvage_value, depreciation_rate, book_value,
        fixed_asset_accounts (
          depreciation_calculation_method
        )
      `)
      .eq("company_id", company_id)
      .eq("status", "active")

    if (asset_ids && asset_ids.length > 0) {
      assetsQuery = assetsQuery.in("id", asset_ids)
    }

    if (account_id) {
      assetsQuery = assetsQuery.eq("account_id", account_id)
    }

    const { data: assets, error: assetsError } = await assetsQuery

    if (assetsError) {
      console.error("Error fetching assets:", assetsError)
      return NextResponse.json({ error: assetsError.message }, { status: 500 })
    }

    if (!assets || assets.length === 0) {
      return NextResponse.json({ error: "No hay activos para procesar" }, { status: 404 })
    }

    const results: any[] = []
    const errors: any[] = []
    const skipped: any[] = []

    const daysInMonth = getDaysInMonth(year, month)
    const daysInYear = getDaysInYear(year)

    for (const asset of assets) {
      try {
        const acquisitionDate = parseLocalDate(asset.acquisition_date)

        if (!shouldDepreciateInPeriod(acquisitionDate, year, month)) {
          skipped.push({
            asset_id: asset.id,
            asset_name: asset.name,
            reason: `Adquirido el ${acquisitionDate.toLocaleDateString("es-PE")} - posterior al período seleccionado`,
          })
          continue
        }

        // Consultar el saldo justo antes de cada cálculo. Solo los períodos
        // retroactivos pueden tener un registro oculto por otro más reciente.
        const { data: lastRecord, error: balanceError } = await supabase
          .from("depreciation_records")
          .select("year, month, accumulated_depreciation, closing_balance")
          .eq("fixed_asset_id", asset.id)
          .order("year", { ascending: false })
          .order("month", { ascending: false })
          .limit(1)
          .maybeSingle()

        if (balanceError) throw balanceError
        const period = Number(year) * 12 + Number(month)
        const latest = lastRecord ? lastRecord.year * 12 + lastRecord.month : null
        let exists = latest === period
        if (latest !== null && latest > period) {
          const { data, error } = await supabase.from("depreciation_records")
            .select("id").eq("fixed_asset_id", asset.id).eq("year", year).eq("month", month)
            .limit(1).maybeSingle()
          if (error) throw error
          exists = !!data
        }
        if (exists) {
          errors.push({ asset_id: asset.id, asset_name: asset.name, error: "Ya existe registro para este período" })
          continue
        }

        // Calcular depreciación
        const depreciableBase = asset.acquisition_cost - (asset.salvage_value || 0)
        const annualDepreciation = depreciableBase * (asset.depreciation_rate / 100)

        const account = Array.isArray(asset.fixed_asset_accounts)
          ? asset.fixed_asset_accounts[0]
          : asset.fixed_asset_accounts
        const methodToUse = calculation_method || account?.depreciation_calculation_method || "monthly"

        let monthlyDepreciation: number
        let actualDaysUsed: number = daysInMonth
        let isFirstMonth = false

        if (methodToUse === "daily") {
          const depreciableDaysInfo = getDepreciableDaysInMonth(acquisitionDate, year, month)
          actualDaysUsed = depreciableDaysInfo.days
          isFirstMonth = depreciableDaysInfo.isFirstMonth

          // Daily method: annual depreciation / days in year * actual depreciable days
          const dailyDepreciation = annualDepreciation / daysInYear
          monthlyDepreciation = Math.round(dailyDepreciation * actualDaysUsed * 100) / 100
        } else {
          const depreciableDaysInfo = getDepreciableDaysInMonth(acquisitionDate, year, month)
          isFirstMonth = depreciableDaysInfo.isFirstMonth
          actualDaysUsed = depreciableDaysInfo.days

          if (isFirstMonth) {
            // Proporcionar la depreciación mensual según los días del primer mes
            const fullMonthlyDepreciation = annualDepreciation / 12
            monthlyDepreciation =
              Math.round(((fullMonthlyDepreciation * actualDaysUsed) / depreciableDaysInfo.totalDaysInMonth) * 100) /
              100
          } else {
            // Monthly method: annual depreciation / 12
            monthlyDepreciation = Math.round((annualDepreciation / 12) * 100) / 100
          }
        }

        // Insert a missing period before later entries, never after their closing balance.
        const later: LedgerRow[] = []
        if (latest !== null && latest > period) {
          const { data, error, count } = await supabase.from("depreciation_records")
            .select("*", { count: "exact" }).eq("fixed_asset_id", asset.id).eq("company_id", company_id)
            .or(`year.gt.${year},and(year.eq.${year},month.gt.${month})`)
            .order("year").order("month").order("id")
          if (error) throw error
          if (!data?.length || count !== data.length) throw new Error("Historial de depreciación incompleto")
          later.push(...data)
        }
        const openingBalance = later[0]?.opening_balance ?? lastRecord?.closing_balance ?? asset.book_value ?? asset.acquisition_cost
        const previousAccumulated = later.length
          ? money(later[0].accumulated_depreciation - later[0].depreciation_amount)
          : lastRecord?.accumulated_depreciation ?? 0
        if (!Number.isFinite(openingBalance) || !Number.isFinite(previousAccumulated) || previousAccumulated < 0) {
          throw new Error("Saldo de depreciación inválido")
        }

        // Verificar que no se deprecie más del valor depreciable
        const maxDepreciation = Math.max(0, depreciableBase - previousAccumulated)
        const actualDepreciation = Math.min(monthlyDepreciation, maxDepreciation)

        const newAccumulated = money(previousAccumulated + actualDepreciation)
        const closingBalance = money(asset.acquisition_cost - newAccumulated)

        const noteText = isFirstMonth
          ? `Método: ${methodToUse === "daily" ? "Diario" : "Mensual"} - Primer mes: ${actualDaysUsed}/${getDaysInMonth(year, month)} días (desde ${acquisitionDate.toLocaleDateString("es-PE")})`
          : `Método: ${methodToUse === "daily" ? `Diario (${actualDaysUsed} días)` : "Mensual (/12)"}`

        const entry = {
          fixed_asset_id: asset.id, year, month, opening_balance: openingBalance,
          depreciation_amount: actualDepreciation, accumulated_depreciation: newAccumulated,
          closing_balance: closingBalance, company_id, calculated_by: user.id, notes: noteText,
        }
        let cumulative = newAccumulated
        let balance = closingBalance
        const adjusted = later.map(row => {
          const opening = balance
          const amount = Math.min(row.depreciation_amount, Math.max(0, money(depreciableBase - cumulative)))
          cumulative = money(cumulative + amount)
          balance = money(asset.acquisition_cost - cumulative)
          return { ...row, opening_balance: opening, depreciation_amount: amount,
            accumulated_depreciation: cumulative, closing_balance: balance }
        })
        // One statement for the new period and every affected ledger entry.
        const ledger = supabase.from("depreciation_records")
        const saved = adjusted.length
          ? await ledger.upsert([{ ...entry, id: crypto.randomUUID(), calculated_at: new Date().toISOString() },
              ...adjusted], { onConflict: "id" }).select("id")
          : await ledger.insert(entry).select("id").single()
        if (saved.error) throw saved.error

        const updated = await supabase.from("fixed_assets")
          .update({ accumulated_depreciation: cumulative, book_value: balance })
          .eq("id", asset.id).eq("company_id", company_id).select("id").single()
        if (updated.error) throw new Error("Se registró la depreciación. Revisa el saldo del activo antes de continuar.")

        results.push({
          asset_id: asset.id,
          asset_name: asset.name,
          calculation_method: methodToUse,
          days_in_month: actualDaysUsed,
          total_days_in_month: daysInMonth,
          is_first_month: isFirstMonth,
          acquisition_date: asset.acquisition_date,
          depreciation_amount: actualDepreciation,
          accumulated_depreciation: newAccumulated,
          closing_balance: closingBalance,
        })
      } catch (err: any) {
        errors.push({ asset_id: asset.id, asset_name: asset.name, error: err.message })
      }
    }

    return NextResponse.json({
      success: true,
      processed: results.length,
      errors: errors.length,
      skipped: skipped.length,
      calculation_info: {
        year,
        month,
        days_in_month: daysInMonth,
        days_in_year: daysInYear,
        account_filter: account_id || "all",
      },
      results,
      errorDetails: errors,
      skippedDetails: skipped,
    })
  } catch (error: any) {
    console.error("Unexpected error in POST /api/fixed-assets/depreciation:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}

// Obtener reporte de depreciación
export async function GET(request: NextRequest) {
  try {
    const supabase = await getSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const companyId = searchParams.get("companyId")
    const year = searchParams.get("year")
    const accountId = searchParams.get("accountId")

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    if (!companyId) {
      return NextResponse.json({ error: "Company ID requerido" }, { status: 400 })
    }

    let query = supabase
      .from("depreciation_records")
      .select(`
        *,
        fixed_assets (
          id,
          name,
          code,
          acquisition_cost,
          depreciation_rate,
          account_id,
          fixed_asset_accounts (
            id,
            code,
            name
          )
        )
      `)
      .eq("company_id", companyId)
      .order("year", { ascending: false })
      .order("month", { ascending: false })

    if (year) {
      query = query.eq("year", Number.parseInt(year))
    }

    const { data: records, error } = await query

    if (error) {
      console.error("Error fetching depreciation records:", error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    let filteredRecords = records || []
    if (accountId && accountId !== "all") {
      filteredRecords = filteredRecords.filter((record: any) => record.fixed_assets?.account_id === accountId)
    }

    return NextResponse.json(filteredRecords)
  } catch (error: any) {
    console.error("Unexpected error in GET /api/fixed-assets/depreciation:", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
