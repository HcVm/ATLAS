import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function MissingQuotationCode() {
  return (
    <main className="atlas-verification min-h-svh flex items-center justify-center p-4">
      <Card className="max-w-md">
        <CardHeader><CardTitle>No se pudo verificar la cotización</CardTitle></CardHeader>
        <CardContent>Escanea el QR de la cotización. Si este enlace es antiguo, solicita una copia actualizada al emisor.</CardContent>
      </Card>
    </main>
  )
}
