# Course Studio

Open /admin with a confirmed owner account. Use the profile menu to return. The development route /course-workshop is a browser-only sandbox with separate drafts and no staff rights. It returns 404 in production.

## A new lesson

1. Pick a master. Each of the 15 path entries holds one course with up to 100 ordered scenes. Each scene can start from an independent position, so one course can cover several games.
2. Open Set position below the board. Browse the master's game where available or paste a FEN or a single PGN. Use the slider and choose Use position.
3. Choose Explain to hold a position, Demonstrate to play a line or Your line to let the student play the side to move. Play both colors to record. Select a move in the strip to return to it. Recording there replaces the rest of the line.
4. For a response, return to a student decision on the main line and choose Alternative from here. Record the student's move and optionally a reply or a longer continuation. Enter the coach's response. The response plays when that line ends. Alternatives must differ on a student move. Avoid making one line a prefix of another.
5. Write the script before attaching audio. Attach one MP3 of up to 4 MiB per speech. Editing the script disconnects the recording. In Timed drawings, select a word and draw the complete set of arrows and circles that should appear then. Clear here ends the previous drawing. For recorded voice, select a word, scrub the audio control to its start, then sync. Without timestamps the player estimates the pace. Right-click circles a square. Right-drag draws an arrow.
6. Preview from the current scene or from the beginning. The preview uses the student player and leaves student progress untouched. To continue a position, Add scene starts at the end of the preceding main line. Set the bottom color under Playback.
7. Local edits stay in the browser. Save shared draft copies a validated lesson to the staff workspace. Load shared draft under Files & versions to retrieve a colleague's changes. Export lesson saves the JSON including audio references. It does not embed MP3 files.
8. Only the owner can publish. Reopening the path loads the release. Previous release restores the last published version to the editor, then Publish makes it live again. Restore default path reverts to the built-in Philidor course or the historical replay for other masters. A new publication overwrites the single previous release. Export before experimenting.

## Boundaries

The player uses recorded branches. After a deviation the coach reacts, then Continue returns to the decision and plays the recorded line. Learners control auto-advance for the entire course. A three-second countdown can be stopped for one explanation without changing the saved preference. A match goes directly to the next scene. Prepared reply books extend the two Philidor games. Mark hypothetical lines as variations to avoid awarding historical stars. Stockfish grades student moves only. No coaching text is generated at runtime. This format covers standard chess, not variants. Student progress stays on the current browser. New game rules, new kinds of interaction, and additional masters beyond the path roster require code.

## Deployment

Set COURSE_ADMIN_ID to the confirmed owner's Supabase Auth UUID in the server environment. Use the app's existing Supabase settings and private service role. The server checks the current user on every staff request. Only the owner manages course_editor in app_metadata. Never use user_metadata for authorization.

Storage uses a private Supabase bucket called yourline-courses with application/json and audio/mpeg, 4 MiB per object. Separate draft, live and previous folders hold each master’s lesson. The voice folder holds immutable MP3s. Anyone with a recording's random playback URL can listen, so use only course-ready media. Publishing is shared across instances using that bucket. Use separate Supabase projects for staging and production. Draft writes are last-write-wins. Publishing checks for a stale base before writing but is not an atomic lock.

Run the course tests with vitest run tests/course and playwright test tests/e2e/course.spec.ts. The browser test expects the bundled Philidor example, so point test builds at a separate backend or run without a published override.
