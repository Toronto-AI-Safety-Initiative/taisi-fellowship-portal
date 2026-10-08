import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The handbook is read from disk at request time, so ship it with the page.
  outputFileTracingIncludes: { "/handbook": ["./content/**"] },
  // Both curricula are on /curriculum, as tabs; the old per-track links open
  // it on that track.
  async redirects() {
    return ["technical", "governance"].flatMap((slug) => [
      { source: `/${slug}`, destination: `/curriculum?track=${slug}`, permanent: false },
      { source: `/curriculum/${slug}`, destination: `/curriculum?track=${slug}`, permanent: false },
    ]);
  },
};

export default nextConfig;
