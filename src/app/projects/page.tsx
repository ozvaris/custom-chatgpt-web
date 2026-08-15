import type { Metadata } from "next";
import { ProjectManagerShell } from "@/components/projects/project-manager-shell";

export const metadata: Metadata = {
  title: "Projects · ChatGPT Content Browser",
};

export default function ProjectsPage() {
  return <ProjectManagerShell />;
}
