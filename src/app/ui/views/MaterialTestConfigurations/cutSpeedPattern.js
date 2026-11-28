// Card coordinates: x to the right, y up. SVG y is flipped when the path is written.
// The slowest line sits at the top. The engraved speed beside each line names it.

export const CUT_SPEED_DEFAULTS = {
    cutSpeedMin: 250,
    cutSpeedMax: 1000,
    cutSpeedStep: 250,
    cutLineLength: 20,
    cutLineSpacing: 6,
};

export const CUT_SPEED_MAX_LINES = 24;

const LABEL_COLUMN = 16;
const LABEL_GAP = 2;
const LABEL_FONT = 4;
const HEADER = LABEL_FONT + 3;

export function cutSpeedSeries(min, max, step) {
    const start = Math.round(Number(min));
    const end = Math.round(Number(max));
    const increment = Math.round(Number(step));
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(increment) || end < start || increment <= 0) {
        return { speeds: [], truncated: false, invalid: true };
    }

    const speeds = [];
    for (let speed = start; speed <= end; speed += increment) {
        speeds.push(speed);
        if (speeds.length > CUT_SPEED_MAX_LINES) {
            return { speeds: [], truncated: true, invalid: false };
        }
    }
    if (speeds[speeds.length - 1] !== end) {
        if (speeds.length + 1 > CUT_SPEED_MAX_LINES) {
            return { speeds: [], truncated: true, invalid: false };
        }
        speeds.push(end);
    }
    return { speeds, truncated: false, invalid: false };
}

export function labelMarkFromRange(range) {
    const power = Math.round(range.powerMin + (range.powerMax - range.powerMin) * 0.35);
    return {
        speed: Math.round((range.speedMin + range.speedMax) / 2),
        power: Math.max(1, Math.min(100, power)),
    };
}

export function layoutCutSpeedCard({ speeds, lineLength, lineSpacing }) {
    const lineStart = LABEL_COLUMN + LABEL_GAP;
    const span = Math.max(speeds.length - 1, 0) * lineSpacing;
    const firstLineY = (LABEL_FONT / 2) + span;
    const lineEnd = lineStart + lineLength;
    const lines = speeds.map((speed, index) => ({
        speed,
        x1: lineStart,
        x2: lineEnd,
        y: firstLineY - index * lineSpacing,
    }));

    return {
        width: lineEnd,
        height: firstLineY + HEADER,
        labelX: LABEL_COLUMN / 2,
        headerY: firstLineY + HEADER / 2,
        labelFont: LABEL_FONT,
        lines,
    };
}

export function svgPathFromCard(originX, originY, points, close) {
    const fmt = (n) => Math.round(n * 1000) / 1000;
    const svgPoint = (x, y) => [fmt(originX + x), fmt(originY - y)];
    const [startX, startY] = svgPoint(points[0][0], points[0][1]);
    let d = `M ${startX} ${startY}`;
    for (let i = 1; i < points.length; i++) {
        const [x, y] = svgPoint(points[i][0], points[i][1]);
        d += ` L ${x} ${y}`;
    }
    if (close) {
        d += ` L ${startX} ${startY}`;
    }
    return d;
}
