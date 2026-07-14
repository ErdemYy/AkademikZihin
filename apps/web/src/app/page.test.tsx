import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "./(public)/page";

describe("HomePage", () => {
  it("ürün değerini ve auth bağlantılarını gösterir", () => {
    render(<HomePage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("tek bir çalışma alanı");
    expect(screen.getByRole("link", { name: "Hesap oluştur" })).toHaveAttribute(
      "href",
      "/auth/register",
    );
    expect(screen.getByRole("link", { name: "Hesabıma git" })).toHaveAttribute(
      "href",
      "/auth/login",
    );
  });
});
