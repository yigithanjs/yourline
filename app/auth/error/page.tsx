import { AuthErrorCard } from "@/components/auth/auth-error-card";
import { sanitizeNextPath } from "@/lib/auth-next-path";

type AuthErrorSearchParams = {
  error?: string | string[];
  error_code?: string | string[];
  error_description?: string | string[];
  next?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<AuthErrorSearchParams>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(firstValue(params.next), "/dashboard");

  return (
    <AuthErrorCard
      initialError={firstValue(params.error)}
      initialErrorCode={firstValue(params.error_code)}
      initialErrorDescription={firstValue(params.error_description)}
      nextPath={nextPath}
    />
  );
}
