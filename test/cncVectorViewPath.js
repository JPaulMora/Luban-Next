import { test } from 'tape';
import CncToolPathGenerator from '../src/server/lib/ToolPathGenerator/CncToolPathGenerator';

function makeSvg(multiplier) {
    return {
        width: 4,
        height: 3,
        viewBox: [0, 0, 4 * multiplier, 3 * multiplier],
        boundingBox: { minX: 0, minY: 0, maxX: 4 * multiplier, maxY: 3 * multiplier },
        shapes: [{
            visibility: true,
            paths: [{
                points: [[0, 0], [4 * multiplier, 0], [4 * multiplier, 3 * multiplier]]
            }]
        }]
    };
}

function makeModel(isRotate, rotationZ) {
    return {
        sourceType: 'svg',
        mode: 'vector',
        materials: { isRotate, diameter: 20 },
        transformation: {
            width: 4, height: 3, scaleX: 1, scaleY: 1, rotationZ, positionX: 0, positionY: 0, positionZ: 0
        },
        gcodeConfig: { targetDepth: 0.1, pathType: 'path', stepOver: 0.4 },
        toolParams: { toolAngle: 180, toolDiameter: 0.4, toolShaftDiameter: 0.4 }
    };
}

test('CNC vector preview uses viewBox coordinates regardless of SVG viewport units', (t) => {
    for (const isRotate of [false, true]) {
        for (const rotationZ of [0, Math.PI / 2]) {
            const model = makeModel(isRotate, rotationZ);
            const reference = new CncToolPathGenerator(model).generateViewPathObj(makeSvg(1), model);
            const scaled = new CncToolPathGenerator(model).generateViewPathObj(makeSvg(10), model);
            t.equal(scaled.width, reference.width);
            t.equal(scaled.height, reference.height);
            t.deepEqual(scaled.boundingBox, reference.boundingBox);
            t.deepEqual(scaled.data, reference.data);
            t.equal(scaled.width, rotationZ === 0 ? 4.4 : 3.4);
            t.equal(scaled.height, rotationZ === 0 ? 3.4 : 4.4);
        }
    }
    t.end();
});
