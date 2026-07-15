import { describe, expect, it } from "vitest";

import {
  flashcardOutputSchema,
  generationFingerprint,
  MockLearningProvider,
  quizOutputSchema,
  summaryOutputSchema,
} from "./provider";
const source = [{ pageStart: 1, pageEnd: 2, content: "Algoritma sonlu adımlardan oluşur." }];
describe("learning provider contracts", () => {
  it("produces source-grounded summary", async () =>
    expect(
      summaryOutputSchema.parse(await new MockLearningProvider().generate("summary", source))
        .sourcePages,
    ).toEqual([1, 2]));
  it("produces valid quiz", async () =>
    expect(
      quizOutputSchema.parse(await new MockLearningProvider().generate("quiz", source)).questions,
    ).toHaveLength(1));
  it("produces valid flashcards", async () =>
    expect(
      flashcardOutputSchema.parse(await new MockLearningProvider().generate("flashcards", source)),
    ).toHaveLength(1));
  it("has deterministic duplicate fingerprint", () =>
    expect(generationFingerprint("quiz", source)).toBe(generationFingerprint("quiz", source)));
  it("rejects missing sources", async () =>
    await expect(new MockLearningProvider().generate("summary", [])).rejects.toThrow(
      "SOURCE_REQUIRED",
    ));
});
