"use client";

import { Printer } from "lucide-react";
import { Dugme } from "@/components/ui";

export function YazdirDugmesi() {
  return (
    <Dugme boyut="kucuk" onClick={() => window.print()}>
      <Printer /> Yazdır
    </Dugme>
  );
}
