import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "/lacrosse/",
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/lacrosse/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        configure(proxy) {
          // Production is same-origin. In development only, translate the Vite
          // origin to Wrangler's origin after checking it matches this dev host.
          proxy.on("proxyReq", (forwarded, request) => {
            if (request.headers.origin === `http://${request.headers.host}`)
              forwarded.setHeader("Origin", "http://localhost:8787");
          });
        },
      },
    },
  },
});
