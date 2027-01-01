import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StickyNoteColor } from '@knowledge-vault/shared';
import { useTempWorkspace, type TempWorkspace } from '../helpers/tempWorkspace.js';

describe('StickyNoteStore', () => {
  let ws: TempWorkspace;

  beforeEach(() => {
    vi.resetModules();
    ws = useTempWorkspace('knault-sticky-store-');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ws.restore();
  });

  async function loadStore() {
    const { StickyNoteStore } = await import('../../modules/graph/stickyNoteStore.js');
    return { StickyNoteStore, store: new StickyNoteStore() };
  }

  it('creates, trims content, defaults invalid colors to yellow, and prepends newest notes', async () => {
    const { store } = await loadStore();

    const first = store.create({
      folderId: 'folder-a',
      nodeId: 'node-1',
      content: '  First note  ',
      color: 'invalid' as StickyNoteColor,
    });
    const second = store.create({
      folderId: 'folder-a',
      nodeId: 'node-2',
      content: 'Second note',
      color: 'purple',
    });

    expect(first.id).toMatch(/^note-/);
    expect(first.content).toBe('First note');
    expect(first.color).toBe('yellow');
    expect(first.createdAt).toBe(first.updatedAt);

    expect(second.color).toBe('purple');
    const listed = store.listByFolder('folder-a');
    expect(listed.map((n) => n.id)).toEqual([second.id, first.id]);
  });

  it('scopes notes cleanly by folder and preserves nodeId metadata', async () => {
    const { store } = await loadStore();

    const noteA1 = store.create({ folderId: 'folder-a', nodeId: 'node-1', content: 'A1' });
    const noteA2 = store.create({ folderId: 'folder-a', nodeId: 'node-2', content: 'A2' });
    const noteB1 = store.create({ folderId: 'folder-b', nodeId: 'node-1', content: 'B1' });

    expect(store.listByFolder('folder-a').map((n) => [n.id, n.nodeId])).toEqual([
      [noteA2.id, 'node-2'],
      [noteA1.id, 'node-1'],
    ]);
    expect(store.listByFolder('folder-b').map((n) => [n.id, n.nodeId])).toEqual([
      [noteB1.id, 'node-1'],
    ]);
    expect(store.listByFolder('folder-missing')).toEqual([]);
  });

  it('updates content and color, refreshes updatedAt, and handles invalid patches', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2027-01-01T10:00:00.000Z'));
      const { store } = await loadStore();
      const created = store.create({
        folderId: 'folder-a',
        nodeId: 'node-1',
        content: 'Initial',
        color: 'blue',
      });

      vi.setSystemTime(new Date('2027-01-01T10:05:00.000Z'));
      const updated = store.update('folder-a', created.id, {
        content: '  Revised content  ',
        color: 'not-a-color' as StickyNoteColor,
      });

      expect(updated).not.toBeNull();
      expect(updated?.content).toBe('Revised content');
      expect(updated?.color).toBe('yellow');
      expect(updated?.createdAt).toBe('2027-01-01T10:00:00.000Z');
      expect(updated?.updatedAt).toBe('2027-01-01T10:05:00.000Z');

      const colorOnly = store.update('folder-a', created.id, { color: 'green' });
      expect(colorOnly?.content).toBe('Revised content');
      expect(colorOnly?.color).toBe('green');
    } finally {
      vi.useRealTimers();
    }
  });

  it('persists create, update, remove, and deleteByFolder across store re-instantiation', async () => {
    const { StickyNoteStore, store } = await loadStore();

    const kept = store.create({ folderId: 'folder-a', nodeId: 'n1', content: 'Keep', color: 'pink' });
    const removed = store.create({ folderId: 'folder-a', nodeId: 'n2', content: 'Remove' });
    store.create({ folderId: 'folder-b', nodeId: 'n3', content: 'Other folder' });

    store.update('folder-a', kept.id, { content: 'Keep updated' });
    expect(store.remove('folder-a', removed.id)).toBe(true);

    const reloaded = new StickyNoteStore();
    expect(reloaded.listByFolder('folder-a')).toHaveLength(1);
    expect(reloaded.listByFolder('folder-a')[0].content).toBe('Keep updated');
    expect(reloaded.listByFolder('folder-a')[0].color).toBe('pink');
    expect(reloaded.listByFolder('folder-b')).toHaveLength(1);

    reloaded.deleteByFolder('folder-a');
    const afterDelete = new StickyNoteStore();
    expect(afterDelete.listByFolder('folder-a')).toEqual([]);
    expect(afterDelete.listByFolder('folder-b')).toHaveLength(1);
  });

  it('handles missing or invalid folder and note IDs safely without throwing', async () => {
    const { store } = await loadStore();
    const note = store.create({ folderId: 'folder-a', nodeId: 'n1', content: 'Existing' });

    expect(store.update('missing-folder', note.id, { content: 'x' })).toBeNull();
    expect(store.update('folder-a', 'missing-note', { content: 'x' })).toBeNull();
    expect(store.update('folder-b', note.id, { content: 'x' })).toBeNull();
    expect(store.remove('missing-folder', note.id)).toBe(false);
    expect(store.remove('folder-a', 'missing-note')).toBe(false);
    expect(() => store.deleteByFolder('missing-folder')).not.toThrow();

    // Existing note remains untouched
    expect(store.listByFolder('folder-a')).toHaveLength(1);
  });

  it('ignores Object.prototype keys across all operations', async () => {
    const { store } = await loadStore();

    for (const protoKey of ['toString', 'constructor', 'valueOf', '__proto__']) {
      expect(store.listByFolder(protoKey)).toEqual([]);
      expect(store.update(protoKey, 'n1', { content: 'x' })).toBeNull();
      expect(store.remove(protoKey, 'n1')).toBe(false);
      expect(() => store.deleteByFolder(protoKey)).not.toThrow();
    }
  });

  it('recovers safely when persisted sticky-notes.json is non-object JSON or malformed', async () => {
    const dataDir = path.join(ws.dir, 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'sticky-notes.json'), '["not","a","map"]', 'utf8');

    const { store: arrayFallbackStore } = await loadStore();
    expect(arrayFallbackStore.listByFolder('folder-a')).toEqual([]);

    vi.resetModules();
    fs.writeFileSync(path.join(dataDir, 'sticky-notes.json'), '{invalid-json', 'utf8');
    const { store: corruptFallbackStore } = await loadStore();
    expect(corruptFallbackStore.listByFolder('folder-a')).toEqual([]);
  });
});
