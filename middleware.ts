import { NextRequest, NextResponse } from "next/server"

export function middleware(request: NextRequest) {
  if (process.env.NEXT_PUBLIC_DEMO === "1" &&
      (request.nextUrl.pathname.startsWith("/api/") || request.method !== "GET" && request.method !== "HEAD")) {
    return NextResponse.json({error:"Servicio desactivado en la demo"}, {status:403})
  }
  return NextResponse.next()
}
export const config = { matcher: ["/((?!_next/|favicon.ico).*)"] }
