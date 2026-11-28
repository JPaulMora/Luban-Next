import { ShapeUtils, Vector2 } from 'three';

import { pointInPaths, signedArea } from './geometry';

// A foil jig: the board is this thick, and the traces stand up by the same amount.
const STENCIL_THICKNESS = 1.5;
const BOARD_MARGIN = 2;

const reversed = (ring) => ring.slice().reverse();

const addTriangle = (positions, a, b, c) => {
    positions.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2]
    );
};

const signedVolume = (positions) => {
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

const flipTriangles = (positions) => {
    const flipped = [];
    for (let i = 0; i < positions.length; i += 9) {
        flipped.push(
            positions[i], positions[i + 1], positions[i + 2],
            positions[i + 6], positions[i + 7], positions[i + 8],
            positions[i + 3], positions[i + 4], positions[i + 5]
        );
    }
    return flipped;
};

const boardRectangle = (paths, margin) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    paths.forEach((ring) => {
        ring.forEach((point) => {
            minX = Math.min(minX, point[0]);
            minY = Math.min(minY, point[1]);
            maxX = Math.max(maxX, point[0]);
            maxY = Math.max(maxY, point[1]);
        });
    });
    return [
        [minX - margin, minY - margin],
        [maxX + margin, minY - margin],
        [maxX + margin, maxY + margin],
        [minX - margin, maxY + margin],
    ];
};

// Positive rings are copper. A negative ring is a hole of the smallest solid that contains it.
const groupShapes = (paths) => {
    const solids = [];
    const holes = [];
    (paths || []).forEach((ring) => {
        if (!ring || ring.length < 3) {
            return;
        }
        const area = signedArea(ring);
        if (area > 0) {
            solids.push(ring);
        } else if (area < 0) {
            holes.push(ring);
        }
    });
    const smallestSolid = (ring) => {
        let best = null;
        let bestArea = Infinity;
        solids.forEach((solid) => {
            const area = Math.abs(signedArea(solid));
            if (solid !== ring && area < bestArea && pointInPaths(ring[0], [solid])) {
                best = solid;
                bestArea = area;
            }
        });
        return best;
    };
    const shapes = solids.map((outer) => ({ outer, holes: [] }));
    holes.forEach((hole) => {
        const owner = smallestSolid(hole);
        const shape = shapes.find((item) => item.outer === owner);
        if (shape) {
            shape.holes.push(hole);
        }
    });
    return shapes;
};

const addCap = (positions, outer, holes, z, up) => {
    const contour = outer.map(([x, y]) => new Vector2(x, y));
    const holeContours = (holes || []).map((hole) => hole.map(([x, y]) => new Vector2(x, y)));
    const faces = ShapeUtils.triangulateShape(contour, holeContours);
    const points = contour.slice();
    holeContours.forEach((hole) => {
        hole.forEach((point) => points.push(point));
    });
    faces.forEach((face) => {
        const verts = face.map((index) => [points[index].x, points[index].y, z]);
        if (up) {
            addTriangle(positions, verts[0], verts[1], verts[2]);
        } else {
            addTriangle(positions, verts[0], verts[2], verts[1]);
        }
    });
};

// Material stays on the left of each ring, so one winding builds an outward wall.
const addWalls = (positions, ring, z0, z1) => {
    const count = ring.length;
    for (let i = 0; i < count; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % count];
        const a0 = [a[0], a[1], z0];
        const b0 = [b[0], b[1], z0];
        const a1 = [a[0], a[1], z1];
        const b1 = [b[0], b[1], z1];
        addTriangle(positions, a0, b0, b1);
        addTriangle(positions, a0, b1, a1);
    }
};

const islandsInHole = (hole, shapes) => shapes.filter((shape) => {
    if (!pointInPaths(shape.outer[0], [hole])) {
        return false;
    }
    const tighter = shapes.some((other) => other.holes.some((otherHole) => (
        otherHole !== hole
        && pointInPaths(shape.outer[0], [otherHole])
        && pointInPaths(otherHole[0], [hole])
    )));
    return !tighter;
});

/**
 * Solid for printing a foil jig.
 * The slab is `thickness` tall and covers the copper plus a small margin.
 * Each trace stands on that slab by the same thickness. Clearances stay at slab height.
 */
const stencilPositions = (paths, thickness = STENCIL_THICKNESS) => {
    const rings = (paths || []).filter((ring) => ring && ring.length >= 3);
    if (!rings.length) {
        throw new Error('No copper geometry found in the Gerber file.');
    }
    const height = thickness;
    const shapes = groupShapes(rings);
    const topLevel = shapes.filter((shape) => shapes.every((other) => (
        other === shape || !pointInPaths(shape.outer[0], [other.outer])
    )));
    const board = boardRectangle(rings, BOARD_MARGIN);
    const positions = [];

    addCap(positions, board, [], 0, false);
    addWalls(positions, board, 0, height);
    addCap(positions, board, topLevel.map((shape) => reversed(shape.outer)), height, true);

    shapes.forEach((shape) => {
        shape.holes.forEach((hole) => {
            const islands = islandsInHole(hole, shapes).map((island) => reversed(island.outer));
            addCap(positions, reversed(hole), islands, height, true);
        });
        addCap(positions, shape.outer, shape.holes, height * 2, true);
        addWalls(positions, shape.outer, height, height * 2);
        shape.holes.forEach((hole) => {
            addWalls(positions, hole, height, height * 2);
        });
    });

    if (signedVolume(positions) < 0) {
        return flipTriangles(positions);
    }
    return positions;
};

const stencilStl = (paths, thickness = STENCIL_THICKNESS) => {
    const positions = stencilPositions(paths, thickness);
    const triangles = positions.length / 9;
    const buffer = Buffer.alloc(84 + (triangles * 50));
    buffer.write('Gerber foil stencil', 0);
    buffer.writeUInt32LE(triangles, 80);
    let offset = 84;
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
        let nx = ((by - ay) * (cz - az)) - ((bz - az) * (cy - ay));
        let ny = ((bz - az) * (cx - ax)) - ((bx - ax) * (cz - az));
        let nz = ((bx - ax) * (cy - ay)) - ((by - ay) * (cx - ax));
        const length = Math.hypot(nx, ny, nz) || 1;
        nx /= length;
        ny /= length;
        nz /= length;
        buffer.writeFloatLE(nx, offset);
        buffer.writeFloatLE(ny, offset + 4);
        buffer.writeFloatLE(nz, offset + 8);
        buffer.writeFloatLE(ax, offset + 12);
        buffer.writeFloatLE(ay, offset + 16);
        buffer.writeFloatLE(az, offset + 20);
        buffer.writeFloatLE(bx, offset + 24);
        buffer.writeFloatLE(by, offset + 28);
        buffer.writeFloatLE(bz, offset + 32);
        buffer.writeFloatLE(cx, offset + 36);
        buffer.writeFloatLE(cy, offset + 40);
        buffer.writeFloatLE(cz, offset + 44);
        offset += 50;
    }
    return buffer;
};

export {
    BOARD_MARGIN,
    STENCIL_THICKNESS,
    stencilPositions,
    stencilStl,
};
