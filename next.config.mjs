export default {
  skipTrailingSlashRedirect: true,
  distDir: process.env.SKYDIO_NEXT_DIST_DIR || '.next',
  serverExternalPackages: ['send', 'mailparser'],
  experimental: { proxyClientMaxBodySize: 11 * 1024 * 1024 },
  async rewrites() {
    return {
      fallback: [{ source: '/:path*', destination: '/api/site/:path*' }],
    };
  },
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: false },
      { source: '/investment.html', destination: '/', permanent: false },
      { source: '/studio', destination: '/studio/dashboard.html', permanent: false },
    ];
  },
};
