import { redirect } from "next/navigation";
import { Suspense } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { findTrainingPathLesson } from "@/lib/training-path-lessons";
import {
  buildLegacyTrainSetLessonHref,
  LEGACY_TRAIN_SET_FALLBACK_HREF,
  parseLessonIdFromLegacySetId,
} from "@/lib/train-legacy-set-route";

type TrainSetPageProps = {
  params: Promise<{ setId: string }>;
};

async function TrainSetRedirectContent({ params }: TrainSetPageProps) {
  noStore();
  const { setId } = await params;
  const lessonId = parseLessonIdFromLegacySetId(setId);
  if (lessonId && findTrainingPathLesson(lessonId)) {
    redirect(buildLegacyTrainSetLessonHref(lessonId));
  }
  redirect(LEGACY_TRAIN_SET_FALLBACK_HREF);
  return null;
}

export default function TrainSetPage({ params }: TrainSetPageProps) {
  return (
    <Suspense fallback={null}>
      <TrainSetRedirectContent params={params} />
    </Suspense>
  );
}
