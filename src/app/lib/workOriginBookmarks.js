export const MAX_WORK_ORIGIN_BOOKMARKS = 64;

export function getWorkOriginDeviceKey(machineIdentifier, connection) {
    if (!machineIdentifier || !connection) {
        return null;
    }

    let connectionIdentifier = null;
    if (connection.serialNumber) {
        connectionIdentifier = `serial:${connection.serialNumber}`;
    } else if (connection.address) {
        connectionIdentifier = `address:${connection.address}`;
    } else if (connection.port) {
        connectionIdentifier = `port:${connection.port}`;
    } else if (connection.name) {
        connectionIdentifier = `name:${connection.name}`;
    }

    return connectionIdentifier ? `${machineIdentifier}::${connectionIdentifier}` : null;
}

export function addWorkOriginBookmark(bookmarks, bookmark, replaceId) {
    const existing = bookmarks || [];
    if (existing.length >= MAX_WORK_ORIGIN_BOOKMARKS) {
        if (!replaceId || !existing.some(item => item.id === replaceId)) {
            throw new Error('Select a saved position to replace.');
        }
        return existing.map(item => (item.id === replaceId ? { ...bookmark, id: replaceId } : item));
    }

    if (replaceId) {
        throw new Error('A position can only be replaced when the list is full.');
    }

    return [...existing, bookmark];
}

export function renameWorkOriginBookmark(bookmarks, id, name) {
    const trimmedName = name.trim();
    if (!trimmedName) {
        throw new Error('A position name is required.');
    }

    let found = false;
    const renamed = (bookmarks || []).map((bookmark) => {
        if (bookmark.id !== id) {
            return bookmark;
        }
        found = true;
        return { ...bookmark, name: trimmedName };
    });

    if (!found) {
        throw new Error('The saved position no longer exists.');
    }
    return renamed;
}

export function deleteWorkOriginBookmark(bookmarks, id) {
    return (bookmarks || []).filter(bookmark => bookmark.id !== id);
}
