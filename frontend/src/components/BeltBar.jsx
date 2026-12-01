export default function BeltBar({ name = "", color = "#2c2c2c", cularCount = 0, cularColor = "#d4a94e", height = 22 }) {
  const stripes = Math.max(0, Math.min(10, Number(cularCount || 0)));
  return (
    <div
      title={name}
      style={{
        position: "relative",
        width: "100%",
        height,
        borderRadius: 6,
        background: color || "#2c2c2c",
        border: "1px solid rgba(255,255,255,0.22)",
        boxShadow: "inset 0 2px 4px rgba(255,255,255,0.18), inset 0 -2px 4px rgba(0,0,0,0.35), 0 2px 6px rgba(0,0,0,0.18)",
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        paddingRight: 10,
        gap: 4,
        overflow: "hidden",
      }}
    >
      {/* Jalur kain halus */}
      <div style={{ position: "absolute", inset: "45% 0", borderTop: "1px solid rgba(255,255,255,0.08)", pointerEvents: "none" }} />
      {Array.from({ length: stripes }).map((_, idx) => (
        <span
          key={idx}
          style={{
            width: 7,
            height: "100%",
            background: cularColor || "#d4a94e",
            boxShadow: "0 0 2px rgba(0,0,0,0.45)",
            zIndex: 1,
          }}
        />
      ))}
    </div>
  );
}
