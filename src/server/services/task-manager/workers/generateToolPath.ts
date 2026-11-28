import fs from 'fs';
import { throttle } from 'lodash';

import { generateRandomPathName } from '../../../../shared/lib/random-utils';
import SVGParser from '../../../../shared/lib/SVGParser';
import { SOURCE_TYPE_RASTER, TOOLPATH_TYPE_VECTOR } from '../../../constants';
import slice from '../../../slicer/call-engine';
import logger from '../../../lib/logger';
import { vbitPocketDiameter, vbitReliefTipDiameter } from '../../../lib/cnc/vbitPocketDiameter';
import {
    centerlineFromCopper,
    cuttingDiameter,
    DEFAULT_ISOLATION_DEPTH,
    DEFAULT_VBIT,
    warningText,
} from '../../../../shared/lib/gerber';
import sendMessage from '../utils/sendMessage';

const log = logger('worker:generateToolPath');

// The canvas shows the copper. The cut is its outline, offset by the live
// tool width, in the same coordinate frame.
const prepareGerberToolpath = (modelInfo) => {
    const uploadName = modelInfo.uploadName || '';
    // Laser follows the copper picture. The clearance offset is a milling cut.
    if (modelInfo.headType !== 'cnc' || !/\.gerber\.svg$/i.test(uploadName)) {
        return null;
    }
    const jsonName = uploadName.replace(/\.gerber\.svg$/i, '.copper.json');
    const jsonPath = `${process.env.Tmpdir}/${jsonName}`;
    if (!fs.existsSync(jsonPath)) {
        return null;
    }
    const copper = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const depth = Number(modelInfo.gcodeConfig && modelInfo.gcodeConfig.targetDepth) || DEFAULT_ISOLATION_DEPTH;
    const tool = modelInfo.toolParams || DEFAULT_VBIT;
    const width = cuttingDiameter({
        toolDiameter: tool.toolDiameter,
        toolAngle: tool.toolAngle,
        toolType: tool.toolType,
        definitionName: tool.definitionName,
    }, depth) || cuttingDiameter(DEFAULT_VBIT, depth);
    const sourceWidth = Number(modelInfo.sourceWidth) || copper.width;
    const sourceHeight = Number(modelInfo.sourceHeight) || copper.height;
    const transform = modelInfo.transformation || {};
    const scaleX = Math.abs(Number(transform.width) / sourceWidth) || 1;
    const scaleY = Math.abs(Number(transform.height) / sourceHeight) || 1;
    const scale = Math.min(scaleX, scaleY) || 1;
    const built = centerlineFromCopper(copper, width / scale);
    const outName = uploadName.replace(/\.gerber\.svg$/i, '.centerline.svg');
    fs.writeFileSync(`${process.env.Tmpdir}/${outName}`, built.svg);
    modelInfo.uploadName = outName;
    if (modelInfo.gcodeConfig) {
        modelInfo.gcodeConfig.pathType = 'path';
    }
    if (!built.narrow) {
        return null;
    }
    return warningText(width, depth);
};

const applyColorFilter = async (modelInfo, taskId) => {
    const colorFilter = modelInfo.colorFilter;
    delete modelInfo.colorFilter;

    if (
        modelInfo.headType !== 'laser'
        || modelInfo.type !== TOOLPATH_TYPE_VECTOR
        || !Array.isArray(colorFilter)
        || colorFilter.length === 0
        || !/\.svg$/i.test(modelInfo.uploadName)
        || /parsed\.svg$/i.test(modelInfo.uploadName)
    ) {
        return;
    }

    const originalPath = `${process.env.Tmpdir}/${modelInfo.uploadName}`;
    if (!fs.existsSync(originalPath)) {
        return;
    }

    try {
        const parser = new SVGParser();
        const parsed = await parser.parseFile(originalPath);
        const filteredName = modelInfo.uploadName.replace(/\.svg$/i, `parsed-color-${taskId}.svg`);
        const filteredPath = `${process.env.Tmpdir}/${filteredName}`;
        await parser.writeFilteredFile(parsed.parsedNode, filteredPath, colorFilter);
        modelInfo.uploadName = filteredName;
    } catch (error) {
        log.warn(`Failed to apply color filter: ${error.message}`);
    }
};

const generateLaserToolPathFromEngine = async (allTasks, onProgress) => {
    // const allResultPromise = [];
    const toolPathLength = allTasks?.length;
    const allResultPromise = allTasks.map(async task => {
        const modelInfos = task.data;
        if (!modelInfos || modelInfos?.length === 0) {
            return Promise.reject(new Error('modelInfo is empty.'));
        }
        const { taskId } = task;
        const warnings = [];
        for (const modelInfo of modelInfos) {
            const warning = prepareGerberToolpath(modelInfo);
            if (warning && warnings.indexOf(warning) === -1) {
                warnings.push(warning);
            }
            const { headType, type, sourceType } = modelInfo;
            if ([TOOLPATH_TYPE_VECTOR + SOURCE_TYPE_RASTER].includes(type + sourceType)) {
                modelInfo.uploadName = modelInfo.processImageName;
            }
            await applyColorFilter(modelInfo, taskId);
            if (!/parsed\.svg$/i.test(modelInfo.uploadName) && !/parsed-color-/.test(modelInfo.uploadName)) {
                const newUploadName = modelInfo.uploadName.replace(/\.svg$/i, 'parsed.svg');
                const uploadPath = `${process.env.Tmpdir}/${newUploadName}`;
                if (fs.existsSync(uploadPath)) {
                    modelInfo.uploadName = newUploadName;
                }
            }
            const gcodeConfig = modelInfo?.gcodeConfig;
            if (headType === 'laser') {
                gcodeConfig.fillDensity = 1 / gcodeConfig.fillInterval;
                gcodeConfig.stepOver = gcodeConfig.fillInterval;
                if (gcodeConfig?.pathType === 'path') {
                    gcodeConfig.movementMode = 'greyscale-line';
                }
            } else {
                gcodeConfig.fillDensity = 1 / gcodeConfig.stepOver;
                gcodeConfig.tabHeight -= gcodeConfig.targetDepth;
                if (gcodeConfig.pathType === 'pocket' || gcodeConfig.pathType === 'fill') {
                    const pocketDiameter = vbitPocketDiameter(modelInfo.toolParams, gcodeConfig.targetDepth);
                    if (pocketDiameter != null && modelInfo.toolParams) {
                        modelInfo.toolParams = {
                            ...modelInfo.toolParams,
                            toolDiameter: pocketDiameter,
                        };
                    }
                }
                if (modelInfo.type === 'sculpt' || modelInfo.mode === 'mesh') {
                    const tipDiameter = vbitReliefTipDiameter(modelInfo.toolParams);
                    if (tipDiameter != null && modelInfo.toolParams) {
                        modelInfo.toolParams = {
                            ...modelInfo.toolParams,
                            toolDiameter: tipDiameter,
                        };
                    }
                }
            }
            modelInfo.toolpathFileName = generateRandomPathName('json');
            modelInfo.identifier = task.identifier;

            // FIXME: Hardcoded for ray
            modelInfo.laserPointOnMode = task.identifier === 'Ray' ? 'inline_mode' : 'switch_mode';
        }

        const sliceParams = {
            headType: modelInfos[0].headType,
            type: modelInfos[0].type,
            data: modelInfos,
            toolPathLength
        };

        return new Promise((resolve, reject) => {
            slice(
                sliceParams,
                onProgress,
                res => {
                    resolve({
                        taskId,
                        filenames: res.filenames,
                        warnings,
                    });
                },
                () => {
                    reject(new Error('Slice Error'));
                }
            );
        });
    });
    return Promise.all(allResultPromise);
};

const generateToolPath = async (allTasks) => {
    const { headType } = allTasks[0];
    if (!['laser', 'cnc'].includes(headType)) {
        return sendMessage({ status: 'fail', value: `Unsupported type: ${headType}` });
    }

    // Fix: Too frequent communication leads to socket reconnection
    const onProgress = throttle(num => {
        allTasks.length === 1 && sendMessage({ status: 'progress', value: num });

        log.info(`Generating toolpath... progress: ${num}`);
    }, 300);

    try {
        const ret = await generateLaserToolPathFromEngine(allTasks, onProgress);

        // Let onProgress throttle finish
        await new Promise((resolve) => setTimeout(resolve, 500));

        sendMessage({ status: 'complete', value: ret });

        return true;
    } catch (err) {
        return sendMessage({ status: 'fail', value: err });
    }
};

export default generateToolPath;
