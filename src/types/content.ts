export type MessageRole = "user" | "assistant";
export type ContentSourceType = "chatgpt" | "manual" | "other";

export interface ContentMessage {
  id: string;
  role: MessageRole;
  html: string;
  plainText: string;
  createdAt: string;
  sourceType: ContentSourceType;
}

export interface ContentDocument {
  id: string;
  slug: string;
  title: string;
  project: string;
  projectId?: string | null;
  projectSortOrder?: number;
  originalSourceUrl?: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  messages: ContentMessage[];
}

export interface SaveExchangeInput {
  documentId?: string;
  title?: string;
  project?: string;
  tags?: string[];
  questionHtml: string;
  answerHtml: string;
  sourceType?: ContentSourceType;
}

export interface UpdateDocumentInput {
  id: string;
  title: string;
  projectId: string;
  originalSourceUrl?: string | null;
}

export interface ContentProject {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  documentCount: number;
}
