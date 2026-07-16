import { describe, expect, it } from "vitest";

import { chunkPages, DocumentExtractor, validateDocument } from "./extractor";
describe("document security and extraction", () => {
  it("accepts matching PDF magic", () =>
    expect(
      validateDocument({
        name: "not.pdf",
        mime: "application/pdf",
        bytes: new TextEncoder().encode("%PDF-1.7"),
      }),
    ).toMatchObject({ extension: "pdf" }));
  it("rejects MIME mismatch", () =>
    expect(() =>
      validateDocument({ name: "x.pdf", mime: "text/plain", bytes: new Uint8Array([1]) }),
    ).toThrow("DOCUMENT_MIME_EXTENSION_MISMATCH"));
  it("rejects bad magic", () =>
    expect(() =>
      validateDocument({
        name: "x.pdf",
        mime: "application/pdf",
        bytes: new TextEncoder().encode("hello"),
      }),
    ).toThrow("DOCUMENT_MAGIC_MISMATCH"));
  it("rejects traversal", () =>
    expect(() =>
      validateDocument({ name: "../x.txt", mime: "text/plain", bytes: new Uint8Array([1]) }),
    ).toThrow("UNSAFE_DOCUMENT_NAME"));
  it("rejects an Office archive with a zip-bomb expansion ratio", () => {
    const bytes = new Uint8Array(46);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint32(20, 1, true);
    view.setUint32(24, 10_000, true);
    expect(() =>
      validateDocument({
        name: "bomb.docx",
        mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        bytes,
      }),
    ).toThrow("DOCUMENT_ARCHIVE_EXPANSION_LIMIT");
  });
  it("extracts UTF-8 text", () =>
    expect(
      new DocumentExtractor().extract({
        extension: "txt",
        bytes: new TextEncoder().encode("Merhaba"),
      })[0]!.content,
    ).toBe("Merhaba"));
  it("chunks with source pages", () =>
    expect(
      chunkPages(
        [
          { pageNumber: 1, content: "abc", method: "plain_text" },
          { pageNumber: 2, content: "def", method: "plain_text" },
        ],
        5,
      ),
    ).toHaveLength(2));
});
