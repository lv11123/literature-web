export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();
  return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}

export function normalizeOtp(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const otp = value.trim();
  return /^\d{6}$/.test(otp) ? otp : null;
}

export function getAuthErrorMessage(value: unknown): string {
  void value;
  return "认证服务暂时不可用，请稍后重试";
}
