const backend = (process.env.BACHATCOPILOT_API_ORIGIN || "http://127.0.0.1:8000").replace(/\/$/, "");
const staticExport = process.env.STATIC_EXPORT === "1";

export default {
  devIndicators: false,
  ...(staticExport
    ? {
        output: "export",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        async rewrites() {
          return [
            { source: "/api/:path*", destination: backend + "/api/:path*" },
            { source: "/healthz", destination: backend + "/health" },
          ];
        },
      }),
};
