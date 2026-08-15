import { NextResponse } from "next/server";
import { reorderProjects } from "@/db/document-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as
    | { projectIds?: unknown }
    | null;

  if (
    !payload ||
    !Array.isArray(payload.projectIds) ||
    !payload.projectIds.every((item) => typeof item === "string")
  ) {
    return NextResponse.json(
      { message: "A valid project order is required." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(reorderProjects(payload.projectIds));
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Project order could not be saved.",
      },
      { status: 400 },
    );
  }
}
