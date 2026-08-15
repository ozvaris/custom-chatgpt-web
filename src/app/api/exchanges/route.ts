import { NextResponse } from "next/server";
import { saveExchange } from "@/db/document-repository";
import type { SaveExchangeInput } from "@/types/content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSaveExchangeInput(value: unknown): value is SaveExchangeInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.questionHtml === "string" &&
    typeof input.answerHtml === "string" &&
    (input.documentId === undefined || typeof input.documentId === "string") &&
    (input.title === undefined || typeof input.title === "string") &&
    (input.project === undefined || typeof input.project === "string") &&
    (input.sourceType === undefined || typeof input.sourceType === "string") &&
    (input.tags === undefined ||
      (Array.isArray(input.tags) && input.tags.every((tag) => typeof tag === "string")))
  );
}

export async function POST(request: Request) {
  const payload = await request.json();

  if (!isSaveExchangeInput(payload)) {
    return NextResponse.json(
      { message: "Invalid entry data was sent." },
      { status: 400 },
    );
  }

  try {
    const document = saveExchange(payload);
    return NextResponse.json(document, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Content could not be saved.",
      },
      { status: 400 },
    );
  }
}
