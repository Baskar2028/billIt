import tailwind from "@tailwindcss/vite";
const proxy = {
  "/api": "http://127.0.0.1:" + (process.env.BILLING_API_PORT || 5000),
};
export default {
  plugins: [tailwind()],
  server: { port: 5173, host: "127.0.0.1", strictPort: true, proxy },
  preview: { host: "127.0.0.1", strictPort: true, proxy },
};
