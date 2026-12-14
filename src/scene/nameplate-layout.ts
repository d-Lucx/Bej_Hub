type Plate = { x: number; y: number; visible: boolean; id: string };

// Keep the first anchor fixed. Prefer moving the next label down, away from the briefing.
export function staggerNameplates<T extends Plate>(labels: T[], height: number, width: (id: string) => number) {
  const placed: {x: number; y: number; width: number}[] = [];
  return labels.map(label => {
    if (!label.visible) return label;
    const w = width(label.id);
    for (const offset of [0, 32, -32, 64, -64]) {
      const y = label.y + offset;
      if (y < 44 || y > height - 8) continue;
      if (placed.some(p => Math.abs(y-p.y) < 31 && Math.abs(label.x-p.x) < (w+p.width)/2 + 6)) continue;
      placed.push({x: label.x, y, width: w});
      return { ...label, y };
    }
    return label;
  });
}
