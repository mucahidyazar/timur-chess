import { notFound } from "next/navigation";
/** Bilinmeyen adresler oyunun kendi 404 sayfasına düşer. */
export default function Missing() { notFound(); }
