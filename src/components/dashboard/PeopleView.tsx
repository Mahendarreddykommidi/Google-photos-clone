import React, { useMemo, useState } from 'react';
import { ArrowLeft, Info, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import { ConfirmDialog, Modal } from '../ui/Modal.tsx';
import type { FaceGroup, PhotoItem } from '../../types/index.ts';
import { cn } from '../../lib/utils.ts';

interface PeopleViewProps {
  groups: FaceGroup[];
  photos: PhotoItem[];
  onCreateGroup: (name: string, kind: 'person' | 'pet', photoIds: string[]) => Promise<void>;
  onUpdateGroup: (
    groupId: string,
    fields: Partial<Pick<FaceGroup, 'name' | 'kind' | 'coverPhotoUrl' | 'photoIds'>>
  ) => Promise<void>;
  onDeleteGroup: (groupId: string) => Promise<void>;
}

export const PeopleView: React.FC<PeopleViewProps> = ({
  groups,
  photos,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
}) => {
  const activeGroupId = useAppStore((s) => s.activeGroupId);
  const setActiveGroupId = useAppStore((s) => s.setActiveGroupId);
  const setViewerPhotoId = useAppStore((s) => s.setViewerPhotoId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FaceGroup | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FaceGroup | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [kindInput, setKindInput] = useState<'person' | 'pet'>('person');
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? null,
    [groups, activeGroupId]
  );

  const openCreate = () => {
    setEditing(null);
    setNameInput('');
    setKindInput('person');
    setPickedIds([]);
    setModalOpen(true);
  };

  const openEdit = (grp: FaceGroup) => {
    setEditing(grp);
    setNameInput(grp.name);
    setKindInput(grp.kind);
    setPickedIds(grp.photoIds);
    setModalOpen(true);
  };

  if (activeGroup) {
    const groupPhotos = photos.filter(
      (p) => !p.isTrashed && activeGroup.photoIds.includes(p.id)
    );
    return (
      <div className="space-y-6 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveGroupId(null)}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover"
              aria-label="Back to People & Pets"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight">
                {activeGroup.name}
              </h1>
              <p className="text-xs text-muted capitalize tabular-nums">
                {activeGroup.kind} · {groupPhotos.length}{' '}
                {groupPhotos.length === 1 ? 'photo' : 'photos'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEdit(activeGroup)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-surface-hover"
            >
              <Pencil className="h-3.5 w-3.5" /> Edit group
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(activeGroup)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-danger hover:bg-danger/10"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
          {groupPhotos.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setViewerPhotoId(p.id)}
              className="aspect-[4/3] rounded-xl overflow-hidden bg-surface"
            >
              <SafeImage
                src={p.thumbnailUrl}
                alt={p.title}
                className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-200"
              />
            </button>
          ))}
        </div>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Remove group?"
          description={`"${deleteTarget?.name ?? ''}" will be removed. Photos remain safe in your library.`}
          confirmLabel="Remove"
          destructive
          onConfirm={async () => {
            if (!deleteTarget) return;
            await onDeleteGroup(deleteTarget.id);
            setDeleteTarget(null);
            setActiveGroupId(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            People & Pets
          </h1>
          <p className="text-sm text-muted">
            Organize photos manually by family, friends, and pets.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover whitespace-nowrap"
        >
          <Plus className="h-4 w-4" /> New group
        </button>
      </div>

      {/* Honest architectural notice */}
      <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-surface border border-border text-xs text-muted leading-relaxed">
        <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <p>
          Automatic facial recognition is not active in this environment. You can create, rename, and curate People &amp; Pets groups manually here, and the schema is ready to connect to a dedicated face-recognition provider later.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="border border-dashed border-border rounded-2xl py-20 text-center space-y-3 bg-surface/40">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-surface flex items-center justify-center text-muted">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-semibold">No groups yet</h2>
          <p className="text-sm text-muted max-w-sm mx-auto">
            Create a group to quickly find photos featuring a favorite person or pet.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
          >
            Add person or pet
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
          {groups.map((grp) => {
            const count = photos.filter((p) => !p.isTrashed && grp.photoIds.includes(p.id)).length;
            return (
              <div key={grp.id} className="group flex flex-col items-center text-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveGroupId(grp.id)}
                  className="relative h-32 w-32 sm:h-36 sm:w-36 rounded-full overflow-hidden bg-surface border border-border ring-2 ring-transparent group-hover:ring-primary/40 transition-all"
                >
                  <SafeImage
                    src={grp.coverPhotoUrl}
                    alt={grp.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => openEdit(grp)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors"
                  >
                    <span>{grp.name}</span>
                    <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-70" />
                  </button>
                  <p className="text-xs text-muted capitalize tabular-nums">
                    {grp.kind} · {count} {count === 1 ? 'photo' : 'photos'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit group' : 'New person or pet group'}
        size="lg"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!nameInput.trim()) return;
            const coverUrl =
              photos.find((p) => pickedIds.includes(p.id))?.thumbnailUrl || editing?.coverPhotoUrl || '';
            if (editing) {
              await onUpdateGroup(editing.id, {
                name: nameInput.trim(),
                kind: kindInput,
                photoIds: pickedIds,
                coverPhotoUrl: coverUrl,
              });
            } else {
              await onCreateGroup(nameInput.trim(), kindInput, pickedIds);
            }
            setModalOpen(false);
          }}
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-muted mb-1">Name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Maya or Sunny"
                className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">Type</label>
              <select
                value={kindInput}
                onChange={(e) => setKindInput(e.target.value as 'person' | 'pet')}
                className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="person">Person</option>
                <option value="pet">Pet</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">
              Select photos ({pickedIds.length} chosen)
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-60 overflow-y-auto p-1">
              {photos
                .filter((p) => !p.isTrashed)
                .map((p) => {
                  const selected = pickedIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setPickedIds((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                      className={cn(
                        'relative aspect-square rounded-lg overflow-hidden bg-surface',
                        selected && 'ring-2 ring-primary ring-offset-2 ring-offset-elevated'
                      )}
                    >
                      <SafeImage src={p.thumbnailUrl} alt={p.title} className="w-full h-full object-cover" />
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-surface-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary-hover"
            >
              {editing ? 'Save changes' : 'Create group'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
