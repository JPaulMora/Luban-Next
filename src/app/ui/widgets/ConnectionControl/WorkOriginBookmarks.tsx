import { Modal, Input, Select } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { HEAD_PRINTING } from '../../../constants';
import { RootState } from '../../../flux/index.def';
import { MachineAgent } from '../../../flux/workspace/MachineAgent';
import { machineStore } from '../../../store/local-storage';
import { Button } from '../../components/Buttons';
import SvgIcon from '../../components/SvgIcon';
import i18n from '../../../lib/i18n';
import {
    addWorkOriginBookmark,
    deleteWorkOriginBookmark,
    getWorkOriginDeviceKey,
    MAX_WORK_ORIGIN_BOOKMARKS,
    renameWorkOriginBookmark
} from '../../../lib/workOriginBookmarks';
import styles from './styles.styl';

interface WorkOriginBookmark {
    id: string;
    name: string;
    x: number;
    y: number;
    z: number;
    b: number | null;
}

interface WorkOriginBookmarksProps {
    workPosition: {
        x: number | string;
        y: number | string;
        z: number | string;
        b: number | string;
        isFourAxis: boolean;
    };
    originOffset: {
        x: number | string;
        y: number | string;
        z: number | string;
        b?: number | string;
    };
    headType: string;
    disabled: boolean;
    onGoToPosition: (position: WorkOriginBookmark) => void;
}

const WorkOriginBookmarks: React.FC<WorkOriginBookmarksProps> = ({
    workPosition,
    originOffset,
    headType,
    disabled,
    onGoToPosition
}) => {
    const { machineIdentifier, server } = useSelector((state: RootState) => state.workspace);
    const deviceKey = useMemo(
        () => getWorkOriginDeviceKey(machineIdentifier, server as MachineAgent),
        [machineIdentifier, server]
    );
    const [bookmarks, setBookmarks] = useState<WorkOriginBookmark[]>([]);
    const [selectedId, setSelectedId] = useState<string>();
    const [modalMode, setModalMode] = useState<'save' | 'rename' | null>(null);
    const [name, setName] = useState('');
    const [replaceId, setReplaceId] = useState<string>();

    useEffect(() => {
        const stored = machineStore.get('workOriginBookmarks', {});
        const deviceBookmarks = deviceKey && stored && Array.isArray(stored[deviceKey]) ? stored[deviceKey] : [];
        setBookmarks(deviceBookmarks);
        setSelectedId(undefined);
        setModalMode(null);
        setReplaceId(undefined);
    }, [deviceKey]);

    const selectedBookmark = bookmarks.find(bookmark => bookmark.id === selectedId);
    const requiresReplacement = modalMode === 'save' && bookmarks.length >= MAX_WORK_ORIGIN_BOOKMARKS;

    const persist = (next: WorkOriginBookmark[]) => {
        if (!deviceKey) {
            return;
        }
        const allBookmarks = machineStore.get('workOriginBookmarks', {}) || {};
        machineStore.replace('workOriginBookmarks', {
            ...allBookmarks,
            [deviceKey]: next
        });
        setBookmarks(next);
    };

    const getMachinePosition = () => {
        const offset = headType === HEAD_PRINTING ? { x: 0, y: 0, z: 0, b: 0 } : originOffset;
        return {
            x: Number(workPosition.x) - Number(offset.x || 0),
            y: Number(workPosition.y) - Number(offset.y || 0),
            z: Number(workPosition.z) - Number(offset.z || 0),
            b: workPosition.isFourAxis ? Number(workPosition.b) - Number(offset.b || 0) : null
        };
    };

    const saveBookmark = () => {
        const position = getMachinePosition();
        if (![position.x, position.y, position.z].every(Number.isFinite)
            || (workPosition.isFourAxis && !Number.isFinite(position.b))) {
            Modal.error({ title: i18n._('key-Workspace/Control/OriginBookmark-Position unavailable') });
            return;
        }

        const id = replaceId || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        const bookmark = { id, name: name.trim(), ...position };
        try {
            const next = addWorkOriginBookmark(bookmarks, bookmark, replaceId);
            persist(next);
            setSelectedId(id);
            setModalMode(null);
        } catch (error) {
            Modal.error({ title: error.message });
        }
    };

    const openSave = () => {
        setName('');
        setReplaceId(undefined);
        setModalMode('save');
    };

    const openRename = () => {
        if (!selectedBookmark) {
            return;
        }
        setName(selectedBookmark.name);
        setModalMode('rename');
    };

    const confirmRename = () => {
        try {
            persist(renameWorkOriginBookmark(bookmarks, selectedId, name));
            setModalMode(null);
        } catch (error) {
            Modal.error({ title: error.message });
        }
    };

    const confirmDelete = () => {
        if (!selectedBookmark) {
            return;
        }
        Modal.confirm({
            title: i18n._('key-Workspace/Control/OriginBookmark-Delete confirmation'),
            content: selectedBookmark.name,
            onOk: () => {
                persist(deleteWorkOriginBookmark(bookmarks, selectedBookmark.id));
                setSelectedId(undefined);
            }
        });
    };

    return (
        <div className={styles['origin-bookmarks']}>
            <div className={styles['origin-bookmarks-header']}>
                {i18n._('key-Workspace/Control/OriginBookmark-Saved positions')}
            </div>
            <div className={styles['origin-bookmarks-content']}>
                <div className={styles['origin-bookmarks-list']}>
                    {bookmarks.map(bookmark => (
                        <button
                            key={bookmark.id}
                            type="button"
                            className={`${styles['origin-bookmark-item']} ${selectedId === bookmark.id ? styles.selected : ''}`}
                            onClick={() => setSelectedId(bookmark.id)}
                            disabled={disabled}
                        >
                            <span className={styles['origin-bookmark-name']}>{bookmark.name}</span>
                            <span className={styles['origin-bookmark-coordinates']}>
                                X{bookmark.x.toFixed(3)} Y{bookmark.y.toFixed(3)} Z{bookmark.z.toFixed(3)}
                                {bookmark.b !== null && ` B${bookmark.b.toFixed(3)}`}
                            </span>
                        </button>
                    ))}
                    {bookmarks.length === 0 && (
                        <div className={styles['origin-bookmarks-empty']}>
                            {i18n._('key-Workspace/Control/OriginBookmark-No saved positions')}
                        </div>
                    )}
                </div>
                <div className={styles['origin-bookmarks-actions']}>
                    <div className="sm-flex justify-space-between align-center margin-bottom-8">
                        <SvgIcon
                            name="Edit"
                            size={24}
                            title={i18n._('key-Workspace/Transport-Edit')}
                            disabled={disabled || !selectedBookmark}
                            onClick={openRename}
                        />
                        <SvgIcon
                            name="Delete"
                            size={24}
                            title={i18n._('key-Workspace/Transport-Delete')}
                            disabled={disabled || !selectedBookmark}
                            onClick={confirmDelete}
                        />
                    </div>
                    <Button
                        width="100%"
                        type="primary"
                        priority="level-three"
                        className="margin-bottom-8 display-block"
                        onClick={openSave}
                        disabled={disabled || !deviceKey}
                    >
                        {i18n._('key-Workspace/Control/OriginBookmark-Save current position')}
                    </Button>
                    <Button
                        width="100%"
                        type="primary"
                        priority="level-three"
                        onClick={() => selectedBookmark && onGoToPosition(selectedBookmark)}
                        disabled={disabled || !selectedBookmark}
                    >
                        {i18n._('key-Workspace/Control/OriginBookmark-Go to saved position')}
                    </Button>
                </div>
            </div>

            <Modal
                visible={modalMode !== null}
                title={modalMode === 'rename'
                    ? i18n._('key-Workspace/Control/OriginBookmark-Rename')
                    : i18n._('key-Workspace/Control/OriginBookmark-Save current position')}
                onCancel={() => setModalMode(null)}
                onOk={modalMode === 'rename' ? confirmRename : saveBookmark}
                okButtonProps={{ disabled: !name.trim() || (requiresReplacement && !replaceId) }}
            >
                <Input
                    autoFocus
                    value={name}
                    maxLength={64}
                    placeholder={i18n._('key-Workspace/Control/OriginBookmark-Position name')}
                    onChange={event => setName(event.target.value)}
                />
                {requiresReplacement && (
                    <Select
                        className="margin-top-8"
                        style={{ width: '100%' }}
                        placeholder={i18n._('key-Workspace/Control/OriginBookmark-Select position to replace')}
                        value={replaceId}
                        options={bookmarks.map(bookmark => ({ value: bookmark.id, label: bookmark.name }))}
                        onChange={setReplaceId}
                    />
                )}
            </Modal>
        </div>
    );
};

export default WorkOriginBookmarks;
