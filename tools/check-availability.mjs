import { pathToFileURL } from "node:url"

export async function checkAvailability(request = fetch) {
  const pages = [["/login", "Iniciar sesión"], ["/terms-and-conditions", "Términos y Condiciones"]]
  for (const [path, marker] of pages) {
    const start = performance.now()
    const response = await request("https://atlas-edu-smoky.vercel.app" + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    })
    if (response.status !== 200) throw new Error(path + " HTTP " + response.status)
    if (!(await response.text()).includes(marker)) throw new Error(path + " sin contenido esperado")
    console.log(path, response.status, Math.round(performance.now() - start), "ms")
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const simulate = process.env.SIMULATE_FAILURE === "true"
    await checkAvailability(simulate ? async () => new Response(null, { status: 503 }) : fetch)
  } catch (error) {
    console.error("::error title=ATLAS disponibilidad::" + error.message)
    process.exitCode = 1
  }
}
