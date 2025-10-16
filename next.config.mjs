/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    turbo: {
      rules: {
        '*.css': {
          loaders: ['postcss-loader']
        }
      }
    }
  }
};

export default nextConfig;
