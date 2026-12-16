import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DomesticPay — Tu sueldo con historial verificable",
    short_name: "DomesticPay",
    description:
      "Pagos de sueldo con fondo de emergencia, adelantos sin intereses y un pasaporte crediticio verificable.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#0F1B2D",
    lang: "es",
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
