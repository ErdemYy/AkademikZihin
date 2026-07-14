import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import HomePage from "./page";

describe("HomePage", () => {
  it("FAZ 1 sistem durumunu erişilebilir başlıklarla gösterir", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { level: 1, name: "AkademikZihin" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Bu fazdaki temel" })).toBeInTheDocument();
    expect(screen.getByText("Geliştirme ortamı hazır")).toBeInTheDocument();
  });
});
