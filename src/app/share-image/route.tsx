import { ImageResponse } from "next/og";

const size = { width: 1200, height: 630 };

export function GET() {
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#faf6ef", color: "#202020" }}>
    <div style={{ fontSize: 86, fontWeight: 700, color: "#c34623" }}>AllRanks</div>
    <div style={{ display: "flex", fontSize: 54, fontWeight: 700, marginTop: 32, letterSpacing: -1 }}>See the world&nbsp;<span style={{ color: "#c34623" }}>through its rankings.</span></div>
    <div style={{ fontSize: 28, marginTop: 28, color: "#5c5650" }}>Maps · Charts · Data stories — every source cited</div>
  </div>, size);
}
