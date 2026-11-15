/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Notes and question JSON are read with fs at request time; ship them with every route.
    outputFileTracingIncludes: { "/**": ["./content/**/*"] },
  },
  webpack: (config) => {
    // pdfjs-dist optionally requires node-canvas; the browser build never needs it.
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
