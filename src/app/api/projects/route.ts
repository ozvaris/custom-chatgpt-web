import { NextResponse } from "next/server";
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from "@/db/document-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(listProjects());
}

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as
    | { name?: unknown; sortOrder?: unknown }
    | null;

  if (!payload || typeof payload.name !== "string") {
    return NextResponse.json(
      { message: "Project name is required." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(
      createProject(
        payload.name,
        typeof payload.sortOrder === "number" ? payload.sortOrder : undefined,
      ),
      { status: 201 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Project could not be created.",
      },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  const payload = (await request.json().catch(() => null)) as
    | { id?: unknown; name?: unknown; sortOrder?: unknown }
    | null;

  if (
    !payload ||
    typeof payload.id !== "string" ||
    typeof payload.name !== "string"
  ) {
    return NextResponse.json(
      { message: "Project ID and name are required." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(
      updateProject(
        payload.id,
        payload.name,
        typeof payload.sortOrder === "number" ? payload.sortOrder : undefined,
      ),
    );
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Project could not be updated.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("id");

  if (!projectId) {
    return NextResponse.json(
      { message: "The project ID to delete is required." },
      { status: 400 },
    );
  }

  try {
    deleteProject(projectId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Project could not be deleted.",
      },
      { status: 400 },
    );
  }
}
