import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Producción corre `node server.js` en una EC2 sin npm (ver deploy/README.md):
  // standalone arma un server con sólo las dependencias que usa.
  output: "standalone",
};

export default nextConfig;
