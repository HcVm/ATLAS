// Mantener una respuesta explícita para clientes antiguos sin procesar credenciales.
export function POST() {
  return Response.json({ error: "El registro público está cerrado. Contacta con un administrador." }, { status: 403 })
}
