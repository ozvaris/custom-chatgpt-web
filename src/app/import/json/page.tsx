import type { Metadata } from "next";
import { JsonImportShell } from "@/components/import/json-import-shell";

export const metadata: Metadata = {
  title: "Import From JSON · ChatGPT Content Browser",
};

export default function JsonImportPage() {
  return <JsonImportShell />;
}

