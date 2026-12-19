import type { NextConfig } from "next";
const config: NextConfig = { devIndicators: false, poweredByHeader: false, outputFileTracingIncludes: {"/api":["./demo/mena.sqlite"]} };
export default config;
