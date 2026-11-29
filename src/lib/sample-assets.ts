function toSvgDataUrl(svg: string): string {
  const encoded = Buffer.from(svg.trim(), "utf-8").toString("base64");
  return `data:image/svg+xml;base64,${encoded}`;
}

export const SAMPLE_LAB_RAMESH_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="440" viewBox="0 0 640 440">
  <rect width="640" height="440" fill="#FFFFFF"/>
  <rect x="0" y="0" width="640" height="64" fill="#0052CC"/>
  <text x="28" y="30" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="18" font-weight="bold">APOLLO DIAGNOSTICS · HYDERABAD</text>
  <text x="28" y="50" fill="#DBEAFE" font-family="Arial, sans-serif" font-size="12">Biochemistry &amp; Glycemic Profile · Report Verified</text>
  <text x="28" y="96" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">Patient: Ramesh Kumar (54Y / M)</text>
  <text x="410" y="96" fill="#475569" font-family="Arial, sans-serif" font-size="12">Sample: 27 Nov 2026</text>
  <line x1="28" y1="112" x2="612" y2="112" stroke="#E2E8F0" stroke-width="1"/>
  <rect x="28" y="128" width="584" height="34" rx="6" fill="#F1F5F9"/>
  <text x="40" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">TEST PARAMETER</text>
  <text x="290" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">RESULT</text>
  <text x="410" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">REFERENCE RANGE</text>
  <text x="40" y="192" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">HbA1c (Glycated Hemoglobin)</text>
  <text x="290" y="192" fill="#DC2626" font-family="Arial, sans-serif" font-size="15" font-weight="bold">8.4 % (High)</text>
  <text x="410" y="192" fill="#64748B" font-family="Arial, sans-serif" font-size="13">&lt; 6.5 % (Target &lt;7.0%)</text>
  <line x1="28" y1="208" x2="612" y2="208" stroke="#F1F5F9"/>
  <text x="40" y="236" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Fasting Blood Glucose</text>
  <text x="290" y="236" fill="#D97706" font-family="Arial, sans-serif" font-size="15" font-weight="bold">164 mg/dL</text>
  <text x="410" y="236" fill="#64748B" font-family="Arial, sans-serif" font-size="13">70 – 100 mg/dL</text>
  <line x1="28" y1="252" x2="612" y2="252" stroke="#F1F5F9"/>
  <text x="40" y="280" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Serum Creatinine</text>
  <text x="290" y="280" fill="#16A34A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">0.98 mg/dL</text>
  <text x="410" y="280" fill="#64748B" font-family="Arial, sans-serif" font-size="13">0.7 – 1.3 mg/dL</text>
  <line x1="28" y1="296" x2="612" y2="296" stroke="#F1F5F9"/>
  <text x="40" y="324" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">LDL Cholesterol</text>
  <text x="290" y="324" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">118 mg/dL</text>
  <text x="410" y="324" fill="#64748B" font-family="Arial, sans-serif" font-size="13">&lt; 100 mg/dL</text>
  <rect x="28" y="356" width="584" height="56" rx="10" fill="#FEF3C7" stroke="#F59E0B"/>
  <text x="44" y="380" fill="#92400E" font-family="Arial, sans-serif" font-size="12" font-weight="bold">Clinical Note: Sub-optimal glycemic control; renal function preserved.</text>
  <text x="44" y="399" fill="#92400E" font-family="Arial, sans-serif" font-size="12">Correlate clinically with diabetic foot wound healing.</text>
</svg>
`);

export const SAMPLE_WOUND_RAMESH_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="420" viewBox="0 0 600 420">
  <defs>
    <radialGradient id="skin" cx="50%" cy="50%" r="60%">
      <stop offset="0%" stop-color="#E6B89C"/>
      <stop offset="100%" stop-color="#C89376"/>
    </radialGradient>
    <radialGradient id="ulcer" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#C2414B"/>
      <stop offset="70%" stop-color="#E06D75"/>
      <stop offset="100%" stop-color="#F2B5A7"/>
    </radialGradient>
  </defs>
  <rect width="600" height="420" fill="#1E293B"/>
  <rect x="40" y="28" width="520" height="330" rx="22" fill="url(#skin)"/>
  <ellipse cx="300" cy="195" rx="88" ry="62" fill="#F4C7B8" opacity="0.7"/>
  <ellipse cx="300" cy="195" rx="44" ry="30" fill="url(#ulcer)" stroke="#9F1239" stroke-width="2" stroke-dasharray="5 3"/>
  <circle cx="288" cy="188" r="7" fill="#FCA5A5" opacity="0.65"/>
  <circle cx="314" cy="202" r="5" fill="#FDE68A" opacity="0.6"/>
  <rect x="26" y="370" width="548" height="36" rx="10" fill="#0F172A" opacity="0.88"/>
  <text x="42" y="393" fill="#E2E8F0" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Right Medial Malleolus · Day 5 Dressing Photo · Clean granulation tissue, minimal erythema</text>
</svg>
`);

export const SAMPLE_LAB_LAKSHMI_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <rect width="640" height="420" fill="#FFFFFF"/>
  <rect x="0" y="0" width="640" height="64" fill="#0052CC"/>
  <text x="28" y="30" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="18" font-weight="bold">VIJAYA DIAGNOSTIC CENTRE · JUBILEE HILLS</text>
  <text x="28" y="50" fill="#DBEAFE" font-family="Arial, sans-serif" font-size="12">Thyroid Profile &amp; Complete Blood Count</text>
  <text x="28" y="96" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">Patient: Lakshmi Devi (42Y / F)</text>
  <text x="410" y="96" fill="#475569" font-family="Arial, sans-serif" font-size="12">Sample: 28 Nov 2026</text>
  <line x1="28" y1="112" x2="612" y2="112" stroke="#E2E8F0"/>
  <rect x="28" y="128" width="584" height="34" rx="6" fill="#F1F5F9"/>
  <text x="40" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">PARAMETER</text>
  <text x="290" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">OBSERVED</text>
  <text x="430" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">NORMAL</text>
  <text x="40" y="192" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">TSH (Ultra-sensitive)</text>
  <text x="290" y="192" fill="#D97706" font-family="Arial, sans-serif" font-size="15" font-weight="bold">7.8 µIU/mL</text>
  <text x="430" y="192" fill="#64748B" font-family="Arial, sans-serif" font-size="13">0.4 – 4.2 µIU/mL</text>
  <text x="40" y="232" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Free T4</text>
  <text x="290" y="232" fill="#16A34A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">1.02 ng/dL</text>
  <text x="430" y="232" fill="#64748B" font-family="Arial, sans-serif" font-size="13">0.8 – 1.8 ng/dL</text>
  <text x="40" y="272" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Hemoglobin</text>
  <text x="290" y="272" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">11.4 g/dL</text>
  <text x="430" y="272" fill="#64748B" font-family="Arial, sans-serif" font-size="13">12.0 – 15.5 g/dL</text>
  <text x="40" y="312" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Total WBC Count</text>
  <text x="290" y="312" fill="#16A34A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">7,600 /µL</text>
  <text x="430" y="312" fill="#64748B" font-family="Arial, sans-serif" font-size="13">4,000 – 11,000 /µL</text>
  <rect x="28" y="346" width="584" height="48" rx="10" fill="#EFF6FF" stroke="#0052CC"/>
  <text x="44" y="375" fill="#0041A8" font-family="Arial, sans-serif" font-size="12" font-weight="bold">TSH mildly elevated; normal WBC rules out acute bacterial leukocytosis.</text>
</svg>
`);

export const SAMPLE_LAB_ANANYA_SVG = toSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <rect width="640" height="420" fill="#FFFFFF"/>
  <rect x="0" y="0" width="640" height="64" fill="#0052CC"/>
  <text x="28" y="30" fill="#FFFFFF" font-family="Arial, sans-serif" font-size="18" font-weight="bold">LAL PATHLABS · BENGALURU</text>
  <text x="28" y="50" fill="#DBEAFE" font-family="Arial, sans-serif" font-size="12">Dengue Recovery Panel · Platelet Trend (Day 7)</text>
  <text x="28" y="96" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">Patient: Ananya Sharma (29Y / F)</text>
  <text x="410" y="96" fill="#475569" font-family="Arial, sans-serif" font-size="12">Sample: 28 Nov 2026</text>
  <line x1="28" y1="112" x2="612" y2="112" stroke="#E2E8F0"/>
  <rect x="28" y="128" width="584" height="34" rx="6" fill="#F1F5F9"/>
  <text x="40" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">TEST</text>
  <text x="290" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">RESULT</text>
  <text x="430" y="150" fill="#334155" font-family="Arial, sans-serif" font-size="12" font-weight="bold">TREND</text>
  <text x="40" y="192" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Platelet Count (Day 7)</text>
  <text x="290" y="192" fill="#16A34A" font-family="Arial, sans-serif" font-size="15" font-weight="bold">1,68,000 /µL</text>
  <text x="430" y="192" fill="#16A34A" font-family="Arial, sans-serif" font-size="13">Up from 82,000 (Day 4)</text>
  <text x="40" y="232" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">Hematocrit (PCV)</text>
  <text x="290" y="232" fill="#16A34A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">37.4 %</text>
  <text x="430" y="232" fill="#64748B" font-family="Arial, sans-serif" font-size="13">Stable (36 – 44%)</text>
  <text x="40" y="272" fill="#0F172A" font-family="Arial, sans-serif" font-size="14">SGOT / SGPT</text>
  <text x="290" y="272" fill="#0F172A" font-family="Arial, sans-serif" font-size="14" font-weight="bold">44 / 48 U/L</text>
  <text x="430" y="272" fill="#16A34A" font-family="Arial, sans-serif" font-size="13">Resolving trend</text>
  <rect x="28" y="316" width="584" height="58" rx="10" fill="#DCFCE7" stroke="#16A34A"/>
  <text x="44" y="341" fill="#166534" font-family="Arial, sans-serif" font-size="13" font-weight="bold">Platelets &gt; 1.5 Lakh/µL · Hematocrit stable · Safe for light home recovery</text>
  <text x="44" y="361" fill="#166534" font-family="Arial, sans-serif" font-size="12">Continue hydration; review if persistent vomiting or gum bleeding occurs.</text>
</svg>
`);
