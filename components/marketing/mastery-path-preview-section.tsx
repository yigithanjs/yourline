import { TRAINING_PATH_LAUNCH_UNITS } from "@/lib/training-path-lessons";

const unitPalette = [
  "#32d563",
  "#18c28e",
  "#16cfa4",
  "#22b3d3",
  "#67c4df",
  "#d8be79",
] as const;

function hexToRgba(hex: string, alpha: number) {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) {
    return `rgba(255,255,255,${alpha})`;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function MasteryPathPreviewSection() {
  return (
    <section id="path" className="mx-auto w-full max-w-7xl py-20 lg:py-24">
      <div className="mx-auto w-full max-w-[614px] px-4 text-center sm:px-6 lg:max-w-[1040px] lg:px-8">
        <h2 className="mb-8 font-[family:var(--font-marketing-body)] text-2xl font-black uppercase tracking-tight text-white sm:text-3xl lg:text-[2.9rem]">
          11 UNITS - 14500 TOTAL POSITIONS
        </h2>
        <div className="grid grid-cols-2 gap-4 text-left md:grid-cols-3 lg:grid-cols-4">
          {TRAINING_PATH_LAUNCH_UNITS.map((unit, index) => {
            const color = unitPalette[index % unitPalette.length];
            const nextColor = unitPalette[(index + 1) % unitPalette.length];

            return (
            <article
              key={unit.id}
              className="group relative overflow-hidden rounded-[24px] border bg-[rgba(8,30,28,0.94)] px-5 py-5 shadow-[0_18px_48px_rgba(0,0,0,0.22)] transition duration-200 hover:-translate-y-1 hover:bg-[rgba(11,47,42,0.98)]"
              style={{
                borderColor: hexToRgba(color, 0.34),
                backgroundImage: `linear-gradient(145deg, ${hexToRgba(color, 0.24)}, ${hexToRgba(nextColor, 0.13)} 48%, rgba(7, 18, 18, 0) 88%)`,
              }}
            >
              <div
                className="absolute inset-x-0 top-0 h-px"
                style={{ backgroundColor: hexToRgba(color, 0.85) }}
              />
              <h3 className="min-h-[3.5rem] font-[family:var(--font-marketing-display)] text-xl leading-tight text-white sm:text-2xl">
                {unit.title}
              </h3>
            </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
