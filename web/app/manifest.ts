import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DomesticPay — Your salary, with a verifiable history",
    short_name: "DomesticPay",
    description:
      "Salary payments with an emergency fund, interest-free advances and a verifiable credit passport.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#0F1B2D",
    lang: "en",
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/icon-192.webp",
        sizes: "192x192",
        type: "image/webp",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/brand/icon-512.webp",
        sizes: "512x512",
        type: "image/webp",
      },
    ],
  };
}
