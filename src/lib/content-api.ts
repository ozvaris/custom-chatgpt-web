import type {
  ContentProject,
  ContentDocument,
  SaveExchangeInput,
  UpdateDocumentInput,
} from "@/types/content";

const DEFAULT_REQUEST_TIMEOUT_MS = 8000;
export interface ImportChatJsonResult {
  document: ContentDocument;
  importedMessageCount: number;
  skippedMessageCount: number;
  importedFromFile: string;
}

export async function fetchProjects(): Promise<ContentProject[]> {
  const response = await fetchWithTimeout("/api/projects", {
    cache: "no-store",
  });

  return readJson<ContentProject[]>(response);
}

export async function createProjectRecord(
  name: string,
  sortOrder: number,
): Promise<ContentProject> {
  const response = await fetchWithTimeout("/api/projects", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name, sortOrder }),
  });

  return readJson<ContentProject>(response);
}

export async function updateProjectRecord(
  id: string,
  name: string,
  sortOrder: number,
): Promise<ContentProject> {
  const response = await fetchWithTimeout("/api/projects", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id, name, sortOrder }),
  });

  return readJson<ContentProject>(response);
}

export async function deleteProjectRecord(projectId: string): Promise<void> {
  const response = await fetchWithTimeout(
    `/api/projects?id=${encodeURIComponent(projectId)}`,
    {
      method: "DELETE",
    },
  );

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;

    throw new Error(error?.message || "Project could not be deleted.");
  }
}

export async function reorderProjectRecords(
  projectIds: string[],
): Promise<ContentProject[]> {
  const response = await fetchWithTimeout("/api/projects/reorder", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ projectIds }),
  });

  return readJson<ContentProject[]>(response);
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new Error(
        "The request timed out while connecting to the server. Check the /api proxy configuration on chatgpt.test.",
      );
    }

    throw error;
  }
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;

    throw new Error(error?.message || "Request failed.");
  }

  return (await response.json()) as T;
}

export async function fetchDocuments(): Promise<ContentDocument[]> {
  const response = await fetchWithTimeout("/api/documents", {
    cache: "no-store",
  });

  return readJson<ContentDocument[]>(response);
}

export async function removeDocument(documentId: string): Promise<void> {
  const response = await fetchWithTimeout(
    `/api/documents?id=${encodeURIComponent(documentId)}`,
    {
      method: "DELETE",
    },
  );

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;

    throw new Error(error?.message || "Document could not be deleted.");
  }
}

export async function updateDocument(
  input: UpdateDocumentInput,
): Promise<ContentDocument> {
  const response = await fetchWithTimeout("/api/documents", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  return readJson<ContentDocument>(response);
}

export async function createExchange(
  input: SaveExchangeInput,
): Promise<ContentDocument> {
  const response = await fetchWithTimeout("/api/exchanges", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });

  return readJson<ContentDocument>(response);
}

export async function importChatJson(
  file: File,
  originalSourceUrl?: string,
  project?: string,
): Promise<ImportChatJsonResult> {
  const formData = new FormData();
  formData.append("file", file);
  if (originalSourceUrl?.trim()) {
    formData.append("originalSourceUrl", originalSourceUrl.trim());
  }
  if (project?.trim()) {
    formData.append("project", project.trim());
  }

  const response = await fetchWithTimeout(
    "/api/json-import",
    {
      method: "POST",
      body: formData,
    },
    180000,
  );

  return readJson<ImportChatJsonResult>(response);
}
