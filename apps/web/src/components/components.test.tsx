import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/auth/actions", () => ({
  requestPasswordResetAction: vi.fn(),
  signInAction: vi.fn(),
  signUpAction: vi.fn(),
  updatePasswordAction: vi.fn(),
}));
vi.mock("@/features/courses/actions", () => ({
  createCourseAction: vi.fn(),
  updateCourseAction: vi.fn(),
}));
vi.mock("@/features/assignments/actions", () => ({
  createAssignmentAction: vi.fn(),
  updateAssignmentAction: vi.fn(),
}));
vi.mock("@/features/exams/actions", () => ({
  createExamAction: vi.fn(),
  updateExamAction: vi.fn(),
}));

import { AssignmentForm } from "@/features/assignments/components/assignment-form";
import { LoginForm } from "@/features/auth/components/auth-forms";
import { CourseForm } from "@/features/courses/components/course-form";
import { ExamForm } from "@/features/exams/components/exam-form";

import { ThemeSwitcher } from "./theme-switcher";
import { ConfirmationDialog } from "./ui/confirmation-dialog";
import { EmptyState } from "./ui/states";

describe("forms", () => {
  it("login formunda erişilebilir alanlar vardır", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("E-posta")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Şifre")).toHaveAttribute("type", "password");
  });
  it("ders formu zorunlu adı gösterir", () => {
    render(<CourseForm />);
    expect(screen.getByLabelText(/Ders adı/)).toBeRequired();
  });
  it("ödev formu durum ve ilerleme alanlarını gösterir", () => {
    render(<AssignmentForm courses={[]} />);
    expect(screen.getByLabelText("Durum")).toBeInTheDocument();
    expect(screen.getByLabelText("İlerleme (%)")).toBeInTheDocument();
  });
  it("sınav formu ders seçimini zorunlu tutar", () => {
    render(<ExamForm courses={[]} />);
    expect(screen.getByLabelText(/Ders \*/)).toBeRequired();
  });
});

describe("common UI", () => {
  it("confirmation dialog onaydan önce kapalıdır", () => {
    render(<ConfirmationDialog action={vi.fn()} description="Kalıcı" title="Sil?" />);
    fireEvent.click(screen.getByRole("button", { name: "Onayla" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("open");
  });
  it("empty state açıklamasını gösterir", () => {
    render(<EmptyState description="Kayıt bulunamadı" title="Boş" />);
    expect(screen.getByText("Kayıt bulunamadı")).toBeInTheDocument();
  });
  it("tema değiştirici sistemden açığa geçer", () => {
    render(<ThemeSwitcher />);
    const button = screen.getByRole("button", { name: /Tema:/ });
    fireEvent.click(button);
    expect(button).toHaveAccessibleName(/Açık/);
  });
});
