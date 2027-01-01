/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // Keep the ZIP reader as a real Node dependency so Vercel traces it into
  // the roster and feed refresh functions. Those runtimes have no unzip binary.
  serverExternalPackages: ['yauzl'],
};

export default nextConfig;