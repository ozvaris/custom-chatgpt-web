import type { Metadata } from "next";
import { ImportWorkspace } from "@/components/import/import-workspace";

export const metadata: Metadata = {
  title: "Add Content · ChatGPT Content Browser",
};

export default function ImportPage() {
  return <ImportWorkspace />;
}
