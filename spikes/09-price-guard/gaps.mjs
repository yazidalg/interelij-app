// Reads a JSON array of oracle records on stdin, prints write time, price and the gap to the previous write.
// argv: <now unix seconds> <"s" | "ms"> (unit of the record timestamps).
const [now, unit] = [Number(process.argv[2]), process.argv[3]];
let input = "";
for await (const chunk of process.stdin) input += chunk;
const rows = JSON.parse(input || "[]")
  .map((r) => ({ ts: Number(r.write_timestamp ?? r.timestamp) / (unit === "ms" ? 1000 : 1), price: r.price }))
  .sort((a, b) => a.ts - b.ts);
const fmt = (s) => (s >= 3600 ? `${(s / 3600).toFixed(2)} h` : `${Math.round(s)} s`);
let prev;
for (const r of rows) {
  const gap = prev === undefined ? "" : `  gap ${fmt(r.ts - prev)}`;
  console.log(`${new Date(r.ts * 1000).toISOString()}  price ${r.price}${gap}`);
  prev = r.ts;
}
if (rows.length) {
  const gaps = rows.slice(1).map((r, i) => r.ts - rows[i].ts);
  console.log(`records ${rows.length}; latest age ${fmt(now - rows.at(-1).ts)}; max gap ${gaps.length ? fmt(Math.max(...gaps)) : "n/a"}`);
} else console.log("no records");
