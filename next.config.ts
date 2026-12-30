import type { NextConfig } from "next";
const privateFiles=["./data/**","./data-demo/**","./demo-generada/**","./demo-profesional-generada/**","./evidencia-ui/**","./**/*.mena","./**/*.key","./**/*.pem","./.env*","./demo/*.sqlite-wal","./demo/*.sqlite-shm","./demo/mena.sqlite"];
const config: NextConfig = {
 devIndicators: false,
 poweredByHeader: false,
 outputFileTracingIncludes: {"/api":["./demo/professional/manifest.json","./demo/professional/part-*.bin"]},
 // Runtime databases, backups, evidence and keys are not deployment assets.
 outputFileTracingExcludes: {"/*":privateFiles,"next-server":privateFiles},
 async headers(){return [{source:"/:path*",headers:[
  {key:"X-Frame-Options",value:"DENY"},
  {key:"X-Content-Type-Options",value:"nosniff"},
  {key:"Referrer-Policy",value:"no-referrer"},
  {key:"Content-Security-Policy",value:"frame-ancestors 'none'; object-src 'none'; base-uri 'self'"}
 ]}];}
};
export default config;
