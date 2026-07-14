import { describe, expect, it } from "vitest";

import { courseSchema } from "./schemas";

const valid = {
  code: "BIL101",
  color: "#3659d9",
  credit: "3",
  difficulty_level: "3",
  ects: "5",
  instructor: "Ada Lovelace",
  name: "Algoritmalar",
};
describe("courseSchema", () => {
  it("sayısal alanları dönüştürür", () =>
    expect(courseSchema.parse(valid)).toMatchObject({ credit: 3, ects: 5 }));
  it("geçersiz rengi reddeder", () =>
    expect(courseSchema.safeParse({ ...valid, color: "red<script>" }).success).toBe(false));
});
