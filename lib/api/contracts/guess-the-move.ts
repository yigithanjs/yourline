import type { ApiErrorResponse } from "@/lib/api/contracts/common";
import type { GuessTheMoveCandidateGame } from "@/lib/guess-the-move";

export type GuessTheMoveLessonResponse =
  | {
      lesson: {
        id: string;
        title: string;
        unitId: string;
        unitTitle: string;
      };
      games: GuessTheMoveCandidateGame[];
    }
  | ApiErrorResponse;
