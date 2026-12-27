/**
 * Move to an absolute position without interpolating XY/B and Z together.
 *
 * @param {{ z: number }} current work-coordinate position
 * @param {{ x: number, y: number, z: number, b?: number }} target position
 * @param {number|string} feed mm/min
 * @returns {string[]}
 */
export function sequenceGoToPosition(current, target, feed) {
    const axes = ['x', 'y', 'b']
        .filter(axis => target[axis] !== null
            && target[axis] !== undefined
            && Number.isFinite(Number(target[axis])))
        .map(axis => `${axis.toUpperCase()}${target[axis]}`);
    const travel = `G0 ${axes.join(' ')} F${feed}`;
    const z = `G0 Z${target.z} F${feed}`;

    return Number(current && current.z) > Number(target.z) ? [travel, z] : [z, travel];
}

/**
 * Two moves to the work origin so Z does not travel with X and Y.
 *
 * @param {{ z: number }} current work-coordinate position
 * @param {number|string} feed mm/min
 * @returns {string[]}
 */
export function sequenceGoToOrigin(current, feed) {
    return sequenceGoToPosition(current, { x: 0, y: 0, z: 0, b: 0 }, feed);
}
