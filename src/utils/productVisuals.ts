function encodeSvg(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export function createEarbudPlaceholderSvg(
  label: string,
  accentHex: string,
  shellHex: string
): string {
  return encodeSvg(`
    <svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none">
      <rect width="160" height="160" rx="20" fill="#F3F8FA"/>
      <rect x="34" y="48" width="92" height="72" rx="24" fill="${shellHex}" stroke="#064B55" stroke-width="2.5"/>
      <path d="M34 74H126" stroke="${accentHex}" stroke-width="2.5"/>
      <rect x="66" y="69" width="28" height="10" rx="5" fill="${accentHex}"/>
      <circle cx="62" cy="59" r="11" fill="#FFFFFF" stroke="#064B55" stroke-width="2"/>
      <circle cx="98" cy="59" r="11" fill="#FFFFFF" stroke="#064B55" stroke-width="2"/>
      <circle cx="62" cy="59" r="4" fill="${accentHex}"/>
      <circle cx="98" cy="59" r="4" fill="${accentHex}"/>
      <text x="80" y="106" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">${label}</text>
    </svg>
  `);
}

export const TUNEZ_E01_IMAGE = createEarbudPlaceholderSvg('E01', '#83D4CE', '#064B55');
export const TUNEZ_E02_IMAGE = createEarbudPlaceholderSvg('E02', '#83D4CE', '#0E6670');
export const TUNEZ_E03_IMAGE = createEarbudPlaceholderSvg('E03', '#38B2AC', '#173E48');
export const GENERIC_PRODUCT_IMAGE = createEarbudPlaceholderSvg('SKU', '#83D4CE', '#064B55');
