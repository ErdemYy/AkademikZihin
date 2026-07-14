export type AppErrorCode =
  | "AUTH_REQUIRED"
  | "CONFLICT"
  | "DATABASE_ERROR"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "UNKNOWN_ERROR"
  | "VALIDATION_ERROR";

export class AppError extends Error {
  public constructor(
    public readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

interface SupabaseLikeError {
  readonly code?: string;
  readonly message?: string;
}

export const mapSupabaseError = (error: SupabaseLikeError | null): AppError => {
  if (!error) {
    return new AppError("UNKNOWN_ERROR", "Beklenmeyen bir hata oluştu.");
  }

  switch (error.code) {
    case "23503":
      return new AppError("CONFLICT", "Seçilen ilişkili kayıt kullanılamıyor.");
    case "23505":
      return new AppError("CONFLICT", "Bu bilgiyle çakışan bir kayıt zaten var.");
    case "23514":
      return new AppError("VALIDATION_ERROR", "Girilen değerlerden biri kabul edilmiyor.");
    case "42501":
      return new AppError("FORBIDDEN", "Bu işlem için erişim izniniz yok.");
    case "PGRST116":
      return new AppError("NOT_FOUND", "Kayıt bulunamadı.");
    default:
      return new AppError("DATABASE_ERROR", "İşlem veritabanında tamamlanamadı.");
  }
};

export const toSafeMessage = (error: unknown): string => {
  if (error instanceof AppError) {
    return error.message;
  }

  return "Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.";
};
