
export function toTitleCase(text: string) {
  return text.replace(/\w\S*/g, (word) =>
    word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
  );
}

export function cleanPONumber(poString: string | null | undefined): string {
  if (!poString) return '';
  
  return poString.split(';')
    .map(part => {
      // Regex to match: PO_NUMBER [SUPPLIER] {CODE:QTY,...}
      const match = part.match(/^(.*?)\s*(?:\[(.*?)\])?\s*\{(.*)\}$|^(.*?)\s*\[(.*?)\]$|^(.*)$/);
      if (match) {
        if (match[1] !== undefined) return match[1].trim();
        if (match[4] !== undefined) return match[4].trim();
        return match[6].trim();
      }
      return part.trim();
    })
    .join(', ');
}

export function getBundleColor(bundleName: string) {
  const raw = bundleName.toLowerCase();
  const clean = raw.replace(/[^a-z0-9]/g, '');
  
  if (clean.includes('littlebits') || clean.includes('aftools') || raw.includes('af tools')) return { bg: '#22c55e', text: '#ffffff', lightBg: '#f0fdf4', border: '#bcf0da' }; // Green
  if (clean.includes('makeymakey')) return { bg: '#f97316', text: '#ffffff', lightBg: '#fff7ed', border: '#fed7aa' }; // Orange
  if (clean.includes('microbit')) return { bg: '#3b82f6', text: '#ffffff', lightBg: '#eff6ff', border: '#bfdbfe' }; // Blue
  if (clean.includes('arduino')) return { bg: '#8b5cf6', text: '#ffffff', lightBg: '#f5f3ff', border: '#ddd6fe' }; // Violet
  if (clean.includes('raspberry')) return { bg: '#ec4899', text: '#ffffff', lightBg: '#fdf2f8', border: '#fbcfe8' }; // Pink
  return null;
}
