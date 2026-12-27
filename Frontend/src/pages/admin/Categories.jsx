import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Sprout, Trash2, X } from 'lucide-react';
import api from '../../lib/api';
import useApi from '../../hooks/useApi';
import useTitle from '../../hooks/useTitle';
import { useCatalog } from '../../context/CatalogContext';
import { useToast } from '../../context/ToastContext';
import { plural } from '../../lib/format';
import { ConfirmDialog, EmptyRow, ErrorRow, PageHeader, Spinner, TableSkeleton } from './ui';

export default function Categories() {
  useTitle('Categories, admin');
  const toast = useToast();
  const { reload: reloadShop } = useCatalog();
  const { data, error, retry } = useApi('/admin/categories');
  const tree = data?.categories;

  // One change at a time: every control is disabled while a save is in flight.
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [addingTo, setAddingTo] = useState(null);

  /** Run a change, then reload this page and the shop's menus. */
  async function change(task, successMessage) {
    setBusy(true);
    try {
      await task();
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      retry();
      reloadShop();
      setBusy(false);
    }
  }

  const add = (name, parent) => {
    // A new category goes after the last one. Counting rows is not enough:
    // after a reorder and a delete, the highest position can exceed the count.
    const siblings = parent ? parent.subcategories : tree;
    const last = siblings.reduce((max, c) => Math.max(max, c.display_order), 0);
    return change(
      () => api.post('/admin/categories', { name, parent_id: parent ? parent.id : null, display_order: last + 1 }),
      `${name} added.`
    );
  };

  const rename = (cat, name) => change(() => api.patch(`/admin/categories/${cat.id}`, { name }));

  /** Swap a category with its neighbour, then renumber the whole list 1..n. */
  function move(siblings, index, direction) {
    const target = index + direction;
    if (target < 0 || target >= siblings.length) return;
    const order = [...siblings];
    [order[index], order[target]] = [order[target], order[index]];
    return change(async () => {
      for (const [i, cat] of order.entries()) {
        if (cat.display_order !== i + 1) await api.patch(`/admin/categories/${cat.id}`, { display_order: i + 1 });
      }
    });
  }

  function askDelete(cat, parent) {
    // The API refuses these two cases; explain them before the admin tries.
    if (!parent && cat.subcategories.length > 0) {
      toast.info(`Delete or move the ${plural(cat.subcategories.length, 'subcategory', 'subcategories')} in ${cat.name} first.`);
      return;
    }
    if (!parent && cat.plant_count > 0) {
      toast.info(`${cat.name} still holds ${plural(cat.plant_count, 'plant')}. Move or delete them first.`);
      return;
    }
    setDeleting({ cat, parent });
  }

  async function confirmDelete() {
    const { cat } = deleting;
    const ok = await change(() => api.delete(`/admin/categories/${cat.id}`), `${cat.name} deleted.`);
    if (ok) setDeleting(null);
  }

  return (
    <>
      <PageHeader title="Categories" description="The order here is the order customers see in the shop." />

      <section className="card mt-6 p-4" aria-labelledby="new-category">
        <h2 id="new-category" className="font-sans text-[0.9375rem] font-semibold text-ink">
          New category
        </h2>
        <NameForm
          className="mt-3"
          placeholder="For example, Bonsai"
          submitLabel="Add category"
          disabled={busy || !tree}
          onSubmit={(name) => add(name, null)}
        />
      </section>

      <section className="card mt-4 overflow-hidden" aria-label="Categories">
        {error ? (
          <ErrorRow message={error.message} onRetry={retry} />
        ) : !tree ? (
          <TableSkeleton rows={6} />
        ) : tree.length === 0 ? (
          <EmptyRow title="No categories yet">Add the first one above. Plants need a category before they can be listed.</EmptyRow>
        ) : (
          <ul className="divide-y divide-rule">
            {tree.map((cat, i) => (
              <li key={cat.id}>
                <CategoryRow
                  cat={cat}
                  index={i}
                  count={tree.length}
                  busy={busy}
                  onRename={(name) => rename(cat, name)}
                  onMove={(direction) => move(tree, i, direction)}
                  onDelete={() => askDelete(cat, null)}
                  onAddSub={() => setAddingTo(addingTo === cat.id ? null : cat.id)}
                  addPlantHref={`/admin/products?add=1&cat=${cat.id}`}
                />
                <ul className="border-t border-rule bg-paper">
                  {cat.subcategories.map((sub, j) => (
                    <li key={sub.id} className="border-b border-rule last:border-b-0">
                      <CategoryRow
                        cat={sub}
                        isSub
                        index={j}
                        count={cat.subcategories.length}
                        busy={busy}
                        onRename={(name) => rename(sub, name)}
                        onMove={(direction) => move(cat.subcategories, j, direction)}
                        onDelete={() => askDelete(sub, cat)}
                        addPlantHref={`/admin/products?add=1&cat=${cat.id}&sub=${sub.id}`}
                      />
                    </li>
                  ))}
                  {addingTo === cat.id && (
                    <li className="px-4 py-3 pl-10">
                      <NameForm
                        autoFocus
                        placeholder={`New subcategory in ${cat.name}`}
                        submitLabel="Add"
                        disabled={busy}
                        onCancel={() => setAddingTo(null)}
                        onSubmit={async (name) => {
                          const ok = await add(name, cat);
                          if (ok) setAddingTo(null);
                          return ok;
                        }}
                      />
                    </li>
                  )}
                  {cat.subcategories.length === 0 && addingTo !== cat.id && (
                    <li className="px-4 py-3 pl-10 text-sm text-muted">No subcategories yet.</li>
                  )}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        busy={busy}
        title={deleting ? `Delete ${deleting.cat.name}?` : ''}
        confirmLabel="Delete category"
      >
        {deleting?.parent && deleting.cat.plant_count > 0 ? (
          <p>
            Its {plural(deleting.cat.plant_count, 'plant')} stay in {deleting.parent.name}, without a subcategory.
          </p>
        ) : (
          <p>No plants are affected.</p>
        )}
        <p>This cannot be undone.</p>
      </ConfirmDialog>
    </>
  );
}

function CategoryRow({ cat, isSub = false, index, count, busy, onRename, onMove, onDelete, onAddSub, addPlantHref }) {
  const [editing, setEditing] = useState(false);

  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 ${isSub ? 'pl-10' : ''}`}>
      <div className="min-w-40 flex-1">
        {editing ? (
          <NameForm
            autoFocus
            initial={cat.name}
            submitLabel="Save"
            compact
            disabled={busy}
            onCancel={() => setEditing(false)}
            onSubmit={async (name) => {
              const ok = name === cat.name ? true : await onRename(name);
              if (ok) setEditing(false);
              return ok;
            }}
          />
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className={isSub ? 'text-ink' : 'font-semibold text-ink'}>{cat.name}</span>
            <span className="tabular text-sm text-muted">{plural(cat.plant_count, 'plant')}</span>
          </p>
        )}
      </div>

      {!editing && (
        <div className="flex flex-wrap items-center gap-0.5">
          <Link to={addPlantHref} className="btn btn-sm btn-soft mr-2" aria-label={`Add a plant to ${cat.name}`}>
            <Sprout size={16} aria-hidden="true" />
            Add plant
          </Link>
          {onAddSub && (
            <button type="button" className="btn btn-sm btn-quiet mr-2" onClick={onAddSub} disabled={busy}>
              <Plus size={16} aria-hidden="true" />
              Subcategory
            </button>
          )}
          <button type="button" className="icon-btn size-10" onClick={() => onMove(-1)} disabled={busy || index === 0} aria-label={`Move ${cat.name} up`}>
            <ArrowUp size={17} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn size-10" onClick={() => onMove(1)} disabled={busy || index === count - 1} aria-label={`Move ${cat.name} down`}>
            <ArrowDown size={17} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn size-10" onClick={() => setEditing(true)} disabled={busy} aria-label={`Rename ${cat.name}`}>
            <Pencil size={17} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn size-10 hover:bg-error-soft hover:text-error" onClick={onDelete} disabled={busy} aria-label={`Delete ${cat.name}`}>
            <Trash2 size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

/** A single name field with its button: used to add and to rename. */
function NameForm({ initial = '', placeholder, submitLabel, onSubmit, onCancel, disabled, autoFocus = false, compact = false, className = '' }) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.select();
  }, [autoFocus]);

  async function submit(event) {
    event.preventDefault();
    const value = name.trim();
    if (!value || saving) return;
    setSaving(true);
    const ok = await onSubmit(value);
    setSaving(false);
    if (ok && !onCancel) setName('');
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && onCancel) {
          event.stopPropagation();
          onCancel();
        }
      }}
      className={`flex items-center gap-2 ${className}`}
    >
      <input
        ref={inputRef}
        className="field field-sm min-w-0 flex-1"
        type="text"
        maxLength={120}
        value={name}
        placeholder={placeholder}
        aria-label={placeholder || 'Category name'}
        onChange={(event) => setName(event.target.value)}
        disabled={disabled && !saving}
      />
      {compact ? (
        <button type="submit" className="icon-btn size-10 bg-leaf text-leaf-ink hover:bg-leaf-deep hover:text-leaf-ink" disabled={!name.trim() || saving} aria-label={submitLabel}>
          {saving ? <Spinner size={16} /> : <Check size={16} aria-hidden="true" />}
        </button>
      ) : (
        <button type="submit" className="btn btn-sm btn-primary" disabled={!name.trim() || saving || disabled}>
          {saving && <Spinner size={16} />}
          {submitLabel}
        </button>
      )}
      {onCancel && (
        <button type="button" className="icon-btn size-10" onClick={onCancel} disabled={saving} aria-label="Cancel">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
