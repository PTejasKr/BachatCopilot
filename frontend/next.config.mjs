const backend = (process.env.BACHATCOPILOT_API_ORIGIN || "http://127.0.0.1:8000").replace(/\/$/, "");

export default {
  async rewrites() {
    return [
      { source: "/api/:path*", destination: backend + "/api/:path*" },
      { source: "/healthz", destination: backend + "/health" },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};
