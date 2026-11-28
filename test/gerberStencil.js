import { test } from 'tape';

import { parseGerber } from '../src/shared/lib/gerber/parseGerber';
import { BOARD_MARGIN, STENCIL_THICKNESS, stencilPositions } from '../src/shared/lib/gerber/stencil';

const square = (x, y, size) => ([
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
]);

const volumeOf = (positions) => {
    let volume = 0;
    for (let i = 0; i < positions.length; i += 9) {
        const ax = positions[i];
        const ay = positions[i + 1];
        const az = positions[i + 2];
        const bx = positions[i + 3];
        const by = positions[i + 4];
        const bz = positions[i + 5];
        const cx = positions[i + 6];
        const cy = positions[i + 7];
        const cz = positions[i + 8];
        volume += (ax * ((by * cz) - (bz * cy)))
            + (ay * ((bz * cx) - (bx * cz)))
            + (az * ((bx * cy) - (by * cx)));
    }
    return volume / 6;
};

const boundsOf = (positions) => {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
        minX = Math.min(minX, positions[i]);
        minY = Math.min(minY, positions[i + 1]);
        minZ = Math.min(minZ, positions[i + 2]);
        maxX = Math.max(maxX, positions[i]);
        maxY = Math.max(maxY, positions[i + 1]);
        maxZ = Math.max(maxZ, positions[i + 2]);
    }
    return { minX, minY, minZ, maxX, maxY, maxZ };
};

test('a copper square becomes a slab with the trace raised on top', (t) => {
    const copper = [square(0, 0, 10)];
    const positions = stencilPositions(copper);
    const bounds = boundsOf(positions);
    const board = 10 + (2 * BOARD_MARGIN);
    const expected = ((board * board) + (10 * 10)) * STENCIL_THICKNESS;
    t.ok(Math.abs(bounds.minX + BOARD_MARGIN) < 1e-6);
    t.ok(Math.abs(bounds.maxX - (10 + BOARD_MARGIN)) < 1e-6);
    t.ok(Math.abs(bounds.minZ) < 1e-6);
    t.ok(Math.abs(bounds.maxZ - (2 * STENCIL_THICKNESS)) < 1e-6);
    t.ok(Math.abs(volumeOf(positions) - expected) < 1e-3, `volume=${volumeOf(positions)}`);
    t.end();
});

test('a clearance stays at slab height and an island in it is raised', (t) => {
    const pour = square(0, 0, 10);
    const hole = square(2, 2, 6).reverse();
    const island = square(4, 4, 2);
    const positions = stencilPositions([pour, hole, island]);
    const copperArea = (10 * 10) - (6 * 6) + (2 * 2);
    const board = 10 + (2 * BOARD_MARGIN);
    const expected = ((board * board) + copperArea) * STENCIL_THICKNESS;
    t.ok(Math.abs(volumeOf(positions) - expected) < 1e-2, `volume=${volumeOf(positions)}`);
    t.end();
});

test('a Gerber region prints as the same raised trace', (t) => {
    const text = [
        '%FSLAX24Y24*%',
        '%MOMM*%',
        'G36*',
        'X0Y0D02*',
        'X100000Y0D01*',
        'X100000Y100000D01*',
        'X0Y100000D01*',
        'X0Y0D01*',
        'G37*',
        'M02*',
    ].join('\n');
    const parsed = parseGerber(text);
    const positions = stencilPositions(parsed.paths);
    const board = 10 + (2 * BOARD_MARGIN);
    const expected = ((board * board) + 100) * STENCIL_THICKNESS;
    t.ok(Math.abs(volumeOf(positions) - expected) < 1e-2, `volume=${volumeOf(positions)}`);
    t.end();
});
