const backend = (process.env.BACHATCOPILOT_API_ORIGIN || "http://127.0.0.1:8000").replace(/\/$/, "");

export default {
  devIndicators: false,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: backend + "/api/:path*" },
      { source: "/healthz", destination: backend + "/health" },
    ];
  },
};
