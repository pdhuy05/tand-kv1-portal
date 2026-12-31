"use client";

export type OwlState = "idle" | "thinking" | "working" | "success" | "error";

/**
 * Mascot "Cú Công Lý": chú cú thẩm phán cầm cán cân công lý. SVG nội tuyến, không cần ảnh ngoài.
 * Trạng thái (data-state) điều khiển hoạt ảnh trong ai-assistant.css:
 *   idle = chớp mắt, bay lơ lửng · thinking = cán cân lắc, mắt đảo, ba chấm · working = rung nhanh, tia sáng
 *   success = nhảy lên + dấu ✓ · error = lắc đầu + dấu !
 */
export default function AiOwl({ state = "idle", still = false, className = "" }: { state?: OwlState; still?: boolean; className?: string }) {
  const INK = "#111111";
  return (
    <svg viewBox="-4 0 134 130" className={`owl ${still ? "owl--still" : ""} ${className}`} data-state={state} role="img" aria-label="Cú Công Lý, trợ lý AI của Tòa án">
      <ellipse cx="60" cy="124" rx="30" ry="4.5" fill={INK} opacity=".16" />
      <g className="owl-body">
        {/* chân */}
        <path d="M46 113 l-5 9 M46 113 v10 M46 113 l5 9 M74 113 l-5 9 M74 113 v10 M74 113 l5 9" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
        {/* thân */}
        <path d="M60 26 C30 26 22 54 22 80 C22 104 38 118 60 118 C82 118 98 104 98 80 C98 54 90 26 60 26Z" fill="#fff" stroke={INK} strokeWidth="3.2" strokeLinejoin="round" />
        {/* lông ức */}
        <path d="M45 90 q6 5 12 0 M63 90 q6 5 12 0 M54 101 q6 5 12 0 M45 110 q6 5 12 0 M63 110 q6 5 12 0" stroke={INK} strokeWidth="2" fill="none" opacity=".5" strokeLinecap="round" />
        {/* cánh trái (vẫy khi rê chuột) */}
        <g className="owl-wing-l">
          <path d="M25 64 C12 76 13 98 28 106 C32 94 32 78 31 64Z" fill={INK} />
        </g>
        {/* mũ thẩm phán */}
        <path d="M32 31 L60 17 L88 31 L60 45Z" fill={INK} />
        <path d="M47 39 v9 q13 7 26 0 v-9" fill={INK} />
        <path d="M88 31 L93 47" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="93" cy="49" r="3.4" fill="var(--accent, #cc0000)" stroke={INK} strokeWidth="1.5" />
        {/* mắt */}
        <g className="owl-eyes">
          <circle cx="46" cy="62" r="13.5" fill="#fff" stroke={INK} strokeWidth="3" />
          <circle cx="74" cy="62" r="13.5" fill="#fff" stroke={INK} strokeWidth="3" />
          <g className="owl-pupils">
            <circle cx="47" cy="63" r="6.5" fill={INK} />
            <circle cx="73" cy="63" r="6.5" fill={INK} />
            <circle cx="49.2" cy="60.5" r="2.2" fill="#fff" />
            <circle cx="75.2" cy="60.5" r="2.2" fill="#fff" />
          </g>
        </g>
        {/* lông mày nghiêm nghị */}
        <path d="M33 48 L55 52 M87 48 L65 52" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        {/* mỏ + má */}
        <path d="M54.5 72 L65.5 72 L60 83Z" fill="var(--accent, #cc0000)" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="37" cy="77" r="4.5" fill="var(--accent, #cc0000)" opacity=".22" />
        <circle cx="83" cy="77" r="4.5" fill="var(--accent, #cc0000)" opacity=".22" />
        {/* cán cân công lý */}
        <g>
          <line x1="104" y1="52" x2="104" y2="86" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <path d="M97 86 h14" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <g className="owl-beam">
            <line x1="88" y1="50" x2="120" y2="50" stroke={INK} strokeWidth="3" strokeLinecap="round" />
            <path d="M90 50 L84 63 M90 50 L96 63 M118 50 L112 63 M118 50 L124 63" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d="M82 63 h16 q-8 8 -16 0Z M110 63 h16 q-8 8 -16 0Z" fill={INK} />
          </g>
          <circle cx="104" cy="48" r="3" fill="var(--accent, #cc0000)" stroke={INK} strokeWidth="1.5" />
        </g>
        {/* cánh phải đang cầm cân */}
        <path d="M94 66 C107 70 113 84 107 95 C98 93 94 84 94 66Z" fill={INK} />
      </g>
      {/* hiệu ứng theo trạng thái */}
      <g className="owl-dots" fill={INK}>
        <circle cx="10" cy="34" r="3" />
        <circle cx="19" cy="25" r="3.4" />
        <circle cx="30" cy="17" r="3.8" />
      </g>
      <g className="owl-spark" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <path d="M8 30 l3 -9 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3Z" fill="var(--accent, #cc0000)" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
      </g>
      <g className="owl-ok" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <circle cx="16" cy="22" r="11" fill={INK} stroke="#fff" strokeWidth="2" />
        <path d="M10.5 22.5 l4 4 l7.5 -8.5" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g className="owl-err" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <circle cx="16" cy="22" r="11" fill="var(--accent, #cc0000)" stroke="#fff" strokeWidth="2" />
        <path d="M16 15.5 v8 M16 27.5 v.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}