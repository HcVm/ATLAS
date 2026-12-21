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
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ]
  },
};

export default nextConfig;
