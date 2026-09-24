import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The handbook is read from disk at request time, so ship it with the page.
  outputFileTracingIncludes: { "/handbook": ["./content/**"] },
};

export default nextConfig;
