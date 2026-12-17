const apiOrigin = process.env.API_ORIGIN?.trim().replace(/\/+$/, '');

export const config = {
  framework: 'vite',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [
    ...(apiOrigin ? [{ source: '/api/:path*', destination: apiOrigin + '/api/:path*' }] : []),
    { source: '/login', destination: '/index.html' },
    { source: '/:role(admin|manager|reception)/dashboard', destination: '/index.html' },
  ],
};
