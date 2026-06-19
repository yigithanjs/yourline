export function shouldFinalizeWithoutOpponentReply(params: {
  isPlayerToMove: boolean;
  userMoveCount: number;
  requiredUserMoves: number;
  isGameOver: boolean;
}): boolean {
  return (
    !params.isPlayerToMove &&
    !params.isGameOver &&
    params.userMoveCount >= params.requiredUserMoves
  );
}
