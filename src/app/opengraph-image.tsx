import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt =
  "TradeHax AI — institutional market intelligence for retail traders";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Industry-exceeding OG card:
 * - Exact 1200×630 (Facebook, LinkedIn, Slack, Discord, iMessage)
 * - Safe margins ~72px (Twitter crop, mobile preview)
 * - High-contrast ink + gold brand system from docs/BRAND.md
 * - Single clear headline + proof points + domain footer
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0B0D12",
          color: "#ffffff",
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
          padding: "64px 72px",
          position: "relative",
        }}
      >
        {/* Ambient gold glow */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 70% 60% at 12% 18%, rgba(230,184,74,0.18) 0%, transparent 55%), radial-gradient(ellipse 50% 40% at 88% 82%, rgba(61,220,151,0.08) 0%, transparent 50%)",
          }}
        />

        {/* Top: mark + wordmark */}
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            gap: "18px",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "linear-gradient(135deg, #F5D27A 0%, #E6B84A 50%, #D19A2E 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 0 32px rgba(230,184,74,0.35)",
            }}
          >
            <div
              style={{
                color: "#0B0D12",
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: "-0.04em",
                lineHeight: 1,
              }}
            >
              H↑
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={{ fontSize: 32, fontWeight: 700, color: "#F4F4F5" }}>
              TradeHax
            </span>
            <span style={{ fontSize: 32, fontWeight: 700, color: "#E6B84A" }}>AI</span>
          </div>
        </div>

        {/* Headline block */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: 22,
            maxWidth: 980,
          }}
        >
          <div
            style={{
              fontSize: 54,
              fontWeight: 750,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
            }}
          >
            Institutional market intelligence for retail traders
          </div>
          <div
            style={{
              fontSize: 26,
              color: "rgba(244,244,245,0.72)",
              lineHeight: 1.35,
              maxWidth: 900,
            }}
          >
            Free options flow · Dark pool · Gamma · Insiders · AI analysis
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 4 }}>
            {["Free to use", "Pro optional", "Delayed public data"].map((t) => (
              <div
                key={t}
                style={{
                  display: "flex",
                  border: "1px solid rgba(230,184,74,0.35)",
                  background: "rgba(230,184,74,0.08)",
                  borderRadius: 999,
                  padding: "8px 16px",
                  fontSize: 18,
                  color: "#F5D27A",
                  fontWeight: 600,
                }}
              >
                {t}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            position: "relative",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.1)",
            paddingTop: 24,
          }}
        >
          <div style={{ fontSize: 24, fontWeight: 650, color: "#E6B84A" }}>
            tradehaxai.tech
          </div>
          <div style={{ fontSize: 20, color: "rgba(255,255,255,0.4)" }}>
            Not investment advice · Public data only
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
