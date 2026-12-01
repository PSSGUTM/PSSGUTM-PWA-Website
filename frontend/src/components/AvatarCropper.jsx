import { useEffect, useRef, useState } from "react";

const BOX = 260;

export default function AvatarCropper({ src, onCancel, onDone }) {
  const [img, setImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0); // 0, 90, 180, 270
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const im = new Image();
    im.onload = () => {
      setImg(im);
      setZoom(1);
      setRot(0);
      setPos({ x: 0, y: 0 });
    };
    im.src = src;
  }, [src]);

  useEffect(() => {
    if (!img || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    const w = BOX, h = BOX;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);

    const swapped = rot % 180 !== 0;
    const iw = swapped ? img.height : img.width;
    const ih = swapped ? img.width : img.height;
    const baseScale = Math.max(w / iw, h / ih);
    const scale = baseScale * zoom;

    ctx.save();
    ctx.translate(w / 2 + pos.x, h / 2 + pos.y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }, [img, zoom, rot, pos]);

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    setPos({
      x: dragRef.current.ox + (e.clientX - dragRef.current.sx),
      y: dragRef.current.oy + (e.clientY - dragRef.current.sy),
    });
  };

  const onPointerUp = () => { dragRef.current = null; };

  const save = () => {
    if (!img) return;
    const OUT = 512;
    const out = document.createElement("canvas");
    out.width = OUT;
    out.height = OUT;
    const ctx = out.getContext("2d");
    const ratio = OUT / BOX;

    const swapped = rot % 180 !== 0;
    const iw = swapped ? img.height : img.width;
    const ih = swapped ? img.width : img.height;
    const baseScale = Math.max(BOX / iw, BOX / ih);
    const scale = baseScale * zoom * ratio;

    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, OUT, OUT);
    ctx.save();
    ctx.translate(OUT / 2 + pos.x * ratio, OUT / 2 + pos.y * ratio);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();

    out.toBlob((blob) => {
      if (!blob) return;
      onDone(new File([blob], "avatar.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  };

  return (
    <div
      style={{
        marginTop: ".6rem",
        marginBottom: "1rem",
        padding: "1rem",
        borderRadius: 14,
        border: "1.5px solid var(--accent, #D4A94E)",
        background: "var(--card)",
        textAlign: "center",
      }}
    >
      <h4 style={{ margin: "0 0 .25rem" }}>✂️ Sunting &amp; Crop Gambar</h4>
      <p className="small muted" style={{ margin: "0 0 .7rem" }}>Seret gambar untuk laras kedudukan, atau zum masuk/keluar.</p>
      <div
        style={{
          position: "relative",
          width: BOX,
          height: BOX,
          margin: "0 auto",
          borderRadius: "50%",
          overflow: "hidden",
          border: "2.5px solid var(--accent, #D4A94E)",
          touchAction: "none",
          cursor: "grab",
          background: "#111",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <canvas ref={canvasRef} width={BOX} height={BOX} style={{ display: "block", width: BOX, height: BOX }} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: ".6rem", margin: ".85rem 0 .6rem" }}>
        <span className="small">🔍</span>
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          style={{ flex: 1, margin: 0, padding: 0 }}
        />
        <button type="button" className="btn ghost small" onClick={() => setRot((r) => (r + 90) % 360)}>
          ↻ Putar
        </button>
      </div>

      <div className="actions" style={{ justifyContent: "center" }}>
        <button type="button" className="btn" onClick={save}>Simpan Gambar</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Batal</button>
      </div>
    </div>
  );
}
