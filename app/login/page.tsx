import type { Metadata } from "next"
import LoginPageClient from "./login-page-client"

export const metadata: Metadata = {
  title: "Iniciar sesión",
  description: "Accede a tu espacio operativo en ATLAS.",
}

export default function LoginPage() {
  return <LoginPageClient />
}
