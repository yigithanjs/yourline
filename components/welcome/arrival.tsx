import "./welcome.css";

export function Photo({ id, name }: { id: string; name: string }) {
  return (
    <figure className="memoryPrint">
      <div style={{ backgroundImage: "url(/journey/" + id + ".webp)" }} />
      <figcaption>{name}</figcaption>
    </figure>
  );
}

export function Arrival({
  id,
  name,
  year,
  progress = 1,
  joined = false,
}: {
  id: string;
  name: string;
  year: number;
  progress?: number;
  joined?: boolean;
}) {
  const date =
    year + Math.round((new Date().getFullYear() - year) * (1 - progress) ** 2);
  return (
    <div className={joined ? "arrival joined" : "arrival"}>
      <div className="dateRoll">{date}</div>
      <div className="dateStill">{year}</div>
      {progress >= 1 && <Photo id={id} name={name} />}
    </div>
  );
}
