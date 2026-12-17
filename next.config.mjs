/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.NEXT_PUBLIC_DEMO === "1" && {
    env: { NEXT_PUBLIC_SUPABASE_URL: "https://atlas-demo.invalid", NEXT_PUBLIC_SUPABASE_ANON_KEY: "guest" }
  }),
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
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
          ...(process.env.NEXT_PUBLIC_DEMO === "1"
            ? [{ key: 'Content-Security-Policy', value: "connect-src 'self'; frame-ancestors 'self' https://hvega-portfolio.vercel.app http://127.0.0.1:3000 http://localhost:3000" }]
            : [{ key: 'X-Frame-Options', value: 'DENY' }]),
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ]
  },
};

export default nextConfig;
