import type { MetadataRoute } from "next";

// Next types `files` as the DOM `File`, but the manifest spec wants {name, accept}.
const shareTarget = {
  action: "/share-target",
  method: "POST",
  enctype: "multipart/form-data",
  params: { files: [{ name: "file", accept: ["application/pdf", ".pdf"] }] },
} as unknown as NonNullable<MetadataRoute.Manifest["share_target"]>;

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "REPP — Gestão de Repertório & Shows",
    short_name: "REPP",
    description:
      "Repertórios, setlists e partituras para músicos, inclusive offline.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    // Lets other apps (e.g. iReal Pro) share a PDF straight into REPP.
    share_target: shareTarget,
  };
}
