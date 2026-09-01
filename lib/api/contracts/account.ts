import type { ApiErrorResponse, ApiOkResponse } from "@/lib/api/contracts/common";

export type DeleteAccountRequest = {
  confirmation: string;
};

export type DeleteAccountResponse = ApiOkResponse | ApiErrorResponse;
