export type ConfirmationErrorCode =
  | "confirmation_expired"
  | "confirmation_invalid"
  | "confirmation_failed";

export type ConfirmationErrorDetails = {
  code: ConfirmationErrorCode;
  title: string;
  description: string;
};

export function classifyConfirmationError(
  ...signals: Array<string | null | undefined>
): ConfirmationErrorCode {
  const message = signals.filter(Boolean).join(" ").toLowerCase();

  if (message.includes("otp_expired") || message.includes("expired")) {
    return "confirmation_expired";
  }

  if (
    message.includes("confirmation_invalid") ||
    message.includes("access_denied") ||
    message.includes("invalid") ||
    message.includes("token hash") ||
    message.includes("missing")
  ) {
    return "confirmation_invalid";
  }

  return "confirmation_failed";
}

export function getConfirmationErrorDetails(
  ...signals: Array<string | null | undefined>
): ConfirmationErrorDetails {
  const code = classifyConfirmationError(...signals);

  if (code === "confirmation_expired") {
    return {
      code,
      title: "Confirmation link expired",
      description:
        "Use the newest confirmation email. If your account is already confirmed, you can sign in.",
    };
  }

  if (code === "confirmation_invalid") {
    return {
      code,
      title: "Confirmation link is not valid",
      description:
        "The link is incomplete or has already been used. Try signing in first, or request a new email.",
    };
  }

  return {
    code,
    title: "Confirmation could not be completed",
    description:
      "Try signing in first. If your account is still waiting for confirmation, request a new email.",
  };
}
