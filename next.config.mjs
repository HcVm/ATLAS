// No iniciar este entorno de pruebas con credenciales o URL de otro proyecto.
if (process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_ATLAS_DEVELOPMENT === "true") {
  const project = "bvjzlwecejogzbsxwhhs"
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== `https://${project}.supabase.co`) {
    throw new Error("ATLAS de desarrollo requiere el proyecto de ATLASedu")
  }
  for (const key of [process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]) {
    if (key?.startsWith("eyJ") && JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).ref !== project) {
      throw new Error("La clave de Supabase pertenece a otro proyecto")
    }
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Las páginas de instalación y diagnóstico solo son rutas durante next dev.
  pageExtensions: process.env.NODE_ENV === "development"
    ? ["dev.tsx", "tsx", "ts", "jsx", "js"]
    : ["tsx", "ts", "jsx", "js"],
  eslint: { ignoreDuringBuilds: false },
  typescript: { ignoreBuildErrors: false },
  webpack: (config, { isServer }) => {
    config.module.rules.push({
      test: /\.map$/,
      use: 'ignore-loader',
    });
    return config;
  },
  serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core'],
  images: { unoptimized: true },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  async headers() {
    const development = process.env.NODE_ENV === "development"
    const policy = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com https://va.vercel-scripts.com" +
        (development ? " 'unsafe-eval'" : ""),
      "script-src-attr 'none'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' https: data: blob:",
      "connect-src 'self' https: wss: blob: data:" + (development ? " ws:" : ""),
      "worker-src 'self' blob:",
      "frame-src 'self' https: blob: data:",
      "media-src 'self' https: blob: data:",
    ].join("; ")
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Content-Security-Policy', value: policy },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=()' },
          ...(!development ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
        ],
      },
    ]
  },
};

export default nextConfig;
