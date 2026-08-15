import { NextResponse } from "next/server";
import {
  deleteDocument,
  ensureSeedDocuments,
  listDocuments,
  updateDocumentMetadata,
} from "@/db/document-repository";
import type { UpdateDocumentInput } from "@/types/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  ensureSeedDocuments();
  return NextResponse.json(listDocuments());
}

function isUpdateDocumentInput(value: unknown): value is UpdateDocumentInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.id === "string" &&
    typeof input.title === "string" &&
    typeof input.projectId === "string" &&
    (input.originalSourceUrl === undefined ||
      input.originalSourceUrl === null ||
      typeof input.originalSourceUrl === "string")
  );
}

export async function PATCH(request: Request) {
  const payload = await request.json().catch(() => null);

  if (!isUpdateDocumentInput(payload)) {
    return NextResponse.json(
      { message: "Invalid document update data was sent." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(updateDocumentMetadata(payload));
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Document could not be updated.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const documentId = searchParams.get("id");

  if (!documentId) {
    return NextResponse.json(
      { message: "The document ID to delete is required." },
      { status: 400 },
    );
  }

  try {
    deleteDocument(documentId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Document could not be deleted.",
      },
      { status: 400 },
    );
  }
}
