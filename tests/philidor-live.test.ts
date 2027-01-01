import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import draft from "@/lib/course/philidor.json";
import { validate, resolveLine, position } from "@/lib/course/model";
import { lessonStudies } from "@/lib/course/analysis";

const lesson = validate(draft);
const turns = lesson.scenes.filter(s => s.mode === "play");
test("Four chapters lead to six playable decisions and analysis", () => {
  expect(new Set(lesson.scenes.map(s => s.section)).size).toBe(4);
  expect(turns.map(t => t.line[0])).toEqual(["d5","d3","d6","f5","c3","Bd3"]);
  for (const turn of turns) {
    expect(resolveLine(turn,turn.line).kind).toBe("match");
    for (const branch of turn.branches)
      expect(resolveLine(turn,branch.line).kind).toBe("branch");
  }
  expect(lessonStudies(lesson,{[lesson.scenes.indexOf(turns[5])]:["O-O"]})).toHaveLength(6);
});
test("Recorded narration and timed captions are present", () => {
  const check = (path?: string) => expect(path && existsSync("public"+path),path).toBe(true);
  check(lesson.intro?.audio);
  for (const [i,s] of lesson.scenes.entries()) {
    for(const track of [s, ...s.branches, ...Object.values(s.reactions ?? {}), s.familiar]) {
      if (!track) continue;
      check(track.audio);
      expect(track.times.length).toBe(track.text.split(/\s+/).length);
    }
    if(s.mode==="play")check(s.successAudio);
    if(s.skipOnMatch){
      const previous=lesson.scenes[i-1];
      expect(previous.mode).toBe("play");
      expect(previous.line).toEqual(s.line);
      expect(position(previous.fen,previous.line).fen()).toBe(lesson.scenes[i+1].fen);
    }
  }
});
test("The closed and open diagrams change only the pawns",()=>{
  const pieces=(i:number)=>position(lesson.scenes[i].fen,[]).board().flat().filter(p=>p&&p.type!=="p");
  expect(pieces(0)).toEqual(pieces(5));
  const quiz=position(turns[0].fen,turns[0].line);
  for(const sq of ["d5","d6","e4","e5"] as const)expect(quiz.get(sq)?.type).toBe("p");
});

test("The knight only jumps to reachable squares and the close states three principles",()=>{
 const scene=lesson.scenes.find(s=>s.label==="A closed wing")!;
 for(const {marks} of scene.cues) for(const {orig,dest} of marks){
   if(dest) expect(Math.abs(orig.charCodeAt(0)-dest.charCodeAt(0))*Math.abs(+orig[1]- +dest[1])).toBe(2);
 }
 expect(lesson.scenes.slice(-3).map(s=>s.text.split(",")[0])).toEqual(["First","Second","Third"]);
});
