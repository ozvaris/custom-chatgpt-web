import { basename } from "node:path";
import { NextResponse } from "next/server";
import { saveImportedDocument } from "@/db/document-repository";
import { parseChatJsonImport } from "@/features/json-import/parse-chat-json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getJsonFile(formData: FormData): File {
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new Error("You must upload a single JSON file.");
  }

  const fileName = file.name.toLowerCase();
  if (file.type !== "application/json" && !fileName.endsWith(".json")) {
    throw new Error("Only JSON files are supported.");
  }

  return file;
}

function getOriginalSourceUrl(formData: FormData): string | null {
  const value = formData.get("originalSourceUrl");
  if (typeof value !== "string") {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue || null;
}

function getProject(formData: FormData): string | null {
  const value = formData.get("project");
  if (typeof value !== "string") {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue || null;
}

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);

  try {
    if (!formData) {
      throw new Error("No valid form data was sent.");
    }

    const file = getJsonFile(formData);
    const fileText = await file.text();
    const parsedJson = JSON.parse(fileText) as unknown;
    const fallbackTitle = basename(file.name, ".json");
    const parsedImport = parseChatJsonImport(parsedJson, fallbackTitle);
    const originalSourceUrl = getOriginalSourceUrl(formData);
    const project = getProject(formData) ?? parsedImport.project;

    const document = saveImportedDocument({
      title: parsedImport.title,
      project,
      tags: parsedImport.tags,
      messages: parsedImport.messages,
      sourceType: "other",
      originalSourceUrl,
    });

    return NextResponse.json({
      document,
      importedMessageCount: parsedImport.messages.length,
      skippedMessageCount: parsedImport.skippedMessageCount,
      importedFromFile: file.name,
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "The JSON conversation could not be imported.",
      },
      { status: 400 },
    );
  }
}
