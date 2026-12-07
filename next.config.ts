import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Catalogue PDFs are uploaded through a server action (Vercel still caps request bodies at ~4.5 MB).
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  // pdf.js / sharp (and the IMAP / mail parsing libraries) must not be bundled by Turbopack
  // Photos live on Vercel Blob: the optimizer serves WebP in the width the page needs (few widths + a long cache keep the number of transformations low)
  images: {
    formats: ["image/webp"],
    deviceSizes: [640, 1080, 1600],
    imageSizes: [96, 384],
    qualities: [75, 85],
    minimumCacheTTL: 60 * 60 * 24 * 365,
    remotePatterns: [{ protocol: "https", hostname: "*.public.blob.vercel-storage.com" }],
  },
  serverExternalPackages: ["unpdf", "sharp", "@napi-rs/canvas", "imapflow", "mailparser"],
};

export default nextConfig;
