export interface SeedProject {
  name: string;
  sortOrder: number;
}

export const SEED_PROJECTS: SeedProject[] = [
  {
    name: "Matematik",
    sortOrder: 1,
  },
  {
    name: "DevOps",
    sortOrder: 2,
  },
  {
    name: "JSON Import",
    sortOrder: 3,
  },
  {
    name: "Genel",
    sortOrder: 999,
  },
];
