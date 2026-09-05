import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Public careers applications submit their CV through a Server Action.
    // Next.js defaults Server Action bodies to 1 MB, but the application-level
    // policy allows PDF CVs up to 15 MB. Raise the framework transport limit
    // with a small margin for multipart form overhead; the 15 MB application
    // policy (src/lib/storage/validate.ts) is unchanged and still authoritative.
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
};

export default nextConfig;
