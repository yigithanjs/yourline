# Chapter openings

In Course Studio, use Import opening with an opening JSON file or an exported lesson containing an intro. Preview opening runs just that introduction, even before the first position is ready. Preview plays through to the lesson. From here starts at the selected board scene.

Each lesson can include an optional intro object. The working example is in lib/course/philidor.json. Use the selected master's existing path portrait and name. No changes to the lesson player are needed.

- year is the date shown with the portrait.
- audio is a course audio URL. Use the private audio URL returned by Studio's voice upload for new recordings.
- joinAt is the zero-based caption where playback starts if the welcome already introduced this master. It defaults to zero. Direct visits begin at the first caption.
- fen and side set the illustrative position and viewing direction. Keep the same board throughout the opening.
- frames holds short captions in order. Each has text, times and view. Use one time in seconds from the beginning of the audio per whitespace-separated word. Keep times increasing across captions.
- For view, choose portrait, pawn, knight, bishop, rook, queen, king or all. Piece views keep pawns visible. Unselected pieces fade.
- Optional cues use the same marks as lesson scenes. Number words from zero within each caption. A new cue replaces the earlier marks, so include any marks you want to keep.

An opening has no moves or progress checkpoints. A saved lesson resumes at its board scene. Starting from scratch includes the opening. If auto-advance is off, the last caption waits for Continue.
