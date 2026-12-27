import { test } from 'tape';

import { sequenceGoToOrigin, sequenceGoToPosition } from '../src/app/lib/goToOriginSequence';
import { originMoveNeedsConfirm } from '../src/app/lib/originPlausibility';
import {
    addWorkOriginBookmark,
    deleteWorkOriginBookmark,
    getWorkOriginDeviceKey,
    MAX_WORK_ORIGIN_BOOKMARKS,
    renameWorkOriginBookmark
} from '../src/app/lib/workOriginBookmarks';

test('sequenceGoToOrigin travels before it drops, and raises before it travels', (t) => {
    const above = sequenceGoToOrigin({ z: 10 }, 1500);
    t.equal(above[0].indexOf('X0') >= 0, true);
    t.equal(above[1].indexOf('Z0') >= 0, true);
    t.equal(above[0].indexOf('Z0') >= 0, false);

    const below = sequenceGoToOrigin({ z: -2 }, 1500);
    t.equal(below[0].indexOf('Z0') >= 0, true);
    t.equal(below[1].indexOf('X0') >= 0, true);

    const level = sequenceGoToOrigin({ z: 0 }, 1500);
    t.equal(level[0].indexOf('Z0') >= 0, true);
    t.end();
});

test('originMoveNeedsConfirm asks only for a descent past the margin', (t) => {
    t.equal(originMoveNeedsConfirm({ currentZ: 10, targetZ: 0 }), true);
    t.equal(originMoveNeedsConfirm({ currentZ: 0.5, targetZ: 0 }), false);
    t.equal(originMoveNeedsConfirm({ currentZ: 0, targetZ: 0 }), false);
    t.equal(originMoveNeedsConfirm({ currentZ: Number.NaN, targetZ: 0 }), false);
    t.end();
});

test('sequenceGoToPosition keeps Z separate and includes B only when provided', (t) => {
    const descending = sequenceGoToPosition(
        { z: 20 },
        { x: 12, y: 34, z: 5, b: 90 },
        1500
    );
    t.deepEqual(descending, ['G0 X12 Y34 B90 F1500', 'G0 Z5 F1500']);

    const ascending = sequenceGoToPosition(
        { z: 5 },
        { x: 12, y: 34, z: 20 },
        1500
    );
    t.deepEqual(ascending, ['G0 Z20 F1500', 'G0 X12 Y34 F1500']);
    t.deepEqual(
        sequenceGoToPosition({ z: 5 }, { x: 12, y: 34, z: 5, b: null }, 1500),
        ['G0 Z5 F1500', 'G0 X12 Y34 F1500']
    );
    t.end();
});

test('work origin bookmarks are scoped to a machine connection', (t) => {
    const machine = 'Snapmaker 2.0 A350';
    t.notEqual(
        getWorkOriginDeviceKey(machine, { address: '192.168.1.10' }),
        getWorkOriginDeviceKey(machine, { address: '192.168.1.11' })
    );
    t.equal(
        getWorkOriginDeviceKey(machine, { serialNumber: 'device-1', port: '/dev/tty.a' }),
        getWorkOriginDeviceKey(machine, { serialNumber: 'device-1', port: '/dev/tty.b' })
    );
    t.end();
});

test('work origin bookmarks enforce the limit and support replace, rename, and delete', (t) => {
    const bookmarks = Array.from({ length: MAX_WORK_ORIGIN_BOOKMARKS }, (_, index) => ({
        id: String(index),
        name: `Position ${index}`
    }));
    t.throws(() => addWorkOriginBookmark(bookmarks, { id: 'new', name: 'New' }), /Select a saved position/);

    const replaced = addWorkOriginBookmark(bookmarks, { id: 'new', name: 'New' }, '0');
    t.equal(replaced.length, MAX_WORK_ORIGIN_BOOKMARKS);
    t.equal(replaced[0].name, 'New');
    t.equal(renameWorkOriginBookmark(replaced, '0', 'Renamed')[0].name, 'Renamed');
    t.equal(deleteWorkOriginBookmark(replaced, '0').length, MAX_WORK_ORIGIN_BOOKMARKS - 1);
    t.end();
});
