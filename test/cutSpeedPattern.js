import { test } from 'tape';
import {
    cutSpeedSeries,
    labelMarkFromRange,
    layoutCutSpeedCard,
    svgPathFromCard,
} from '../src/app/ui/views/MaterialTestConfigurations/cutSpeedPattern';

test('cut speed series includes both bounds', (t) => {
    const series = cutSpeedSeries(250, 1000, 250);
    t.deepEqual(series.speeds, [250, 500, 750, 1000]);
    t.equal(series.truncated, false);
    t.equal(series.invalid, false);

    const uneven = cutSpeedSeries(200, 1000, 300);
    t.deepEqual(uneven.speeds, [200, 500, 800, 1000]);

    const single = cutSpeedSeries(400, 400, 100);
    t.deepEqual(single.speeds, [400]);
    t.end();
});

test('cut speed series rejects a range that will not fit on one card', (t) => {
    const series = cutSpeedSeries(100, 3000, 50);
    t.equal(series.truncated, true);
    t.deepEqual(series.speeds, []);

    const bad = cutSpeedSeries(1000, 200, 100);
    t.equal(bad.invalid, true);
    t.end();
});

test('cut speed card puts the slowest line on top', (t) => {
    const speeds = [250, 500, 750, 1000];
    const layout = layoutCutSpeedCard({ speeds, lineLength: 20, lineSpacing: 6 });
    t.equal(layout.lines[0].speed, 250);
    t.equal(layout.lines[3].speed, 1000);
    t.ok(layout.lines[0].y > layout.lines[3].y);
    t.equal(layout.lines[0].y - layout.lines[1].y, 6);
    t.equal(layout.lines[0].x2 - layout.lines[0].x1, 20);
    t.equal(layout.width, layout.lines[0].x2);
    t.ok(layout.headerY > layout.lines[0].y);
    t.ok(layout.lines[3].y > 0);
    t.end();
});

test('card paths flip y so the line stays horizontal', (t) => {
    const path = svgPathFromCard(100, 200, [[18, 8], [38, 8]], false);
    t.equal(path, 'M 118 192 L 138 192');
    t.end();
});

test('label mark stays in the light part of an engrave range', (t) => {
    const mark = labelMarkFromRange({
        speedMin: 4000,
        speedMax: 20000,
        powerMin: 8,
        powerMax: 40,
    });
    t.equal(mark.speed, 12000);
    t.equal(mark.power, 19);
    t.end();
});
