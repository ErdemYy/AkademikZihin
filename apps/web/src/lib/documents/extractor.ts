import { createHash } from "node:crypto";

export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
export const MAX_DOCUMENT_PAGES = 500;
export const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;
export const MAX_ARCHIVE_EXPANSION_RATIO = 100;
const mimeByExtension: Record<string, string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  txt: ["text/plain"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
};

export type ExtractedPage = {
  pageNumber: number;
  content: string;
  method: "pdf_text" | "docx_xml" | "pptx_xml" | "plain_text" | "ocr_mock";
};

function validateOfficeArchive(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let compressed = 0;
  let uncompressed = 0;
  let entries = 0;
  for (let offset = 0; offset + 46 <= bytes.byteLength; offset += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) continue;
    compressed += view.getUint32(offset + 20, true);
    uncompressed += view.getUint32(offset + 24, true);
    entries += 1;
    if (entries > 10_000 || uncompressed > MAX_ARCHIVE_UNCOMPRESSED_BYTES)
      throw new Error("DOCUMENT_ARCHIVE_LIMIT");
  }
  if (entries > 0 && uncompressed / Math.max(1, compressed) > MAX_ARCHIVE_EXPANSION_RATIO)
    throw new Error("DOCUMENT_ARCHIVE_EXPANSION_LIMIT");
}

export function validateDocument(input: {
  name: string;
  mime: string;
  bytes: Uint8Array;
  declaredPages?: number;
}) {
  const name = input.name.normalize("NFKC");
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (name.includes("/") || name.includes("\\") || name.startsWith("."))
    throw new Error("UNSAFE_DOCUMENT_NAME");
  if (!mimeByExtension[extension]?.includes(input.mime))
    throw new Error("DOCUMENT_MIME_EXTENSION_MISMATCH");
  if (input.bytes.byteLength < 1 || input.bytes.byteLength > MAX_DOCUMENT_BYTES)
    throw new Error("DOCUMENT_SIZE_INVALID");
  if ((input.declaredPages ?? 1) > MAX_DOCUMENT_PAGES) throw new Error("DOCUMENT_PAGE_LIMIT");
  const b = input.bytes;
  const magicOk =
    extension === "pdf"
      ? new TextDecoder().decode(b.slice(0, 5)) === "%PDF-"
      : ["docx", "pptx"].includes(extension)
        ? b[0] === 0x50 && b[1] === 0x4b
        : extension === "png"
          ? b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
          : ["jpg", "jpeg"].includes(extension)
            ? b[0] === 0xff && b[1] === 0xd8
            : true;
  if (!magicOk) throw new Error("DOCUMENT_MAGIC_MISMATCH");
  if (["docx", "pptx"].includes(extension)) validateOfficeArchive(b);
  return {
    extension,
    sha256: createHash("sha256").update(b).digest("hex"),
    safeName: name.replace(/[^\p{L}\p{N}._ -]/gu, "_"),
  };
}

export class DocumentExtractor {
  extract(input: { extension: string; bytes: Uint8Array }): ExtractedPage[] {
    if (input.extension === "txt") {
      const content = new TextDecoder("utf-8", { fatal: true }).decode(input.bytes).trim();
      if (!content) throw new Error("DOCUMENT_EMPTY");
      return [{ pageNumber: 1, content, method: "plain_text" }];
    }
    return [
      {
        pageNumber: 1,
        content: "[mock extraction: live parser credentials/runtime not configured]",
        method: ["png", "jpg", "jpeg"].includes(input.extension)
          ? "ocr_mock"
          : input.extension === "pdf"
            ? "pdf_text"
            : input.extension === "docx"
              ? "docx_xml"
              : "pptx_xml",
      },
    ];
  }
}

export function chunkPages(pages: ExtractedPage[], maxChars = 6000) {
  const chunks: {
    pageStart: number;
    pageEnd: number;
    content: string;
    tokenEstimate: number;
    hash: string;
  }[] = [];
  let content = "";
  let start = 1;
  let end = 1;
  const push = () => {
    if (!content.trim()) return;
    chunks.push({
      pageStart: start,
      pageEnd: end,
      content: content.trim(),
      tokenEstimate: Math.ceil(content.length / 4),
      hash: createHash("sha256").update(content.trim()).digest("hex"),
    });
    content = "";
  };
  for (const page of pages) {
    if (content && content.length + page.content.length + 2 > maxChars) {
      push();
      start = page.pageNumber;
    }
    if (!content) start = page.pageNumber;
    end = page.pageNumber;
    content += `${page.content}\n\n`;
  }
  push();
  return chunks;
}
