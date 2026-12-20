import { Card } from "@/components/ui/card"
import { CompanySelector } from "@/components/layout/company-selector"

export function CompanyPrompt({ area }: { area: string }) {
  return (
    <Card className="mx-auto my-12 max-w-md space-y-4 p-6 text-center">
      <h1 className="text-xl font-bold">Selecciona una empresa</h1>
      <p className="text-sm text-muted-foreground">
        Para consultar {area}, elige la empresa con la que vas a trabajar.
      </p>
      <CompanySelector prompt />
    </Card>
  )
}
