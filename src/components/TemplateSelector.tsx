import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { createBlankTemplate } from '../lib/normalize';
import { EmailTemplate } from '../types/template';

interface TemplateSelectorProps {
  templates: EmailTemplate[];
  selectedTemplateId: string | null;
  onSelect: (templateId: string) => void;
  onCreate: (template: EmailTemplate) => void;
}

interface NewTemplateForm {
  name: string;
  description: string;
  category: string;
  orgId: string;
}

const EMPTY_FORM: NewTemplateForm = {
  name: '',
  description: '',
  category: 'Marketing',
  orgId: 'org_local',
};

/** Template list with search/filter and a "create from scratch" form. */
export function TemplateSelector({
  templates,
  selectedTemplateId,
  onSelect,
  onCreate,
}: TemplateSelectorProps): ReactElement {
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<NewTemplateForm>(EMPTY_FORM);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return templates;
    return templates.filter((template) =>
      [
        template.name,
        template.description ?? '',
        template.status ?? '',
        template.metadata?.category ?? '',
        (template.metadata?.tags ?? []).join(' '),
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    );
  }, [templates, query]);

  const submitNewTemplate = () => {
    const template = createBlankTemplate({
      name: form.name || 'Untitled template',
      description: form.description,
      category: form.category,
      orgId: form.orgId,
    });
    onCreate(template);
    setForm(EMPTY_FORM);
    setFormOpen(false);
  };

  return (
    <section className="panel selector-panel" aria-label="Templates">
      <h2 className="panel-title">Templates</h2>
      <input
        type="search"
        className="text-input"
        placeholder="Search name, tag, status…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="Search templates"
      />
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => setFormOpen((open) => !open)}
      >
        {formOpen ? 'Cancel new template' : '+ Create new template'}
      </button>

      {formOpen && (
        <div className="new-template-form">
          <label className="field">
            <span>Name</span>
            <input
              className="text-input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Welcome email"
            />
          </label>
          <label className="field">
            <span>Description</span>
            <input
              className="text-input"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="What is this email for?"
            />
          </label>
          <label className="field">
            <span>Category</span>
            <input
              className="text-input"
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Org ID</span>
            <input
              className="text-input"
              value={form.orgId}
              onChange={(event) => setForm({ ...form, orgId: event.target.value })}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={submitNewTemplate}
            disabled={form.name.trim().length === 0}
          >
            Create template
          </button>
          <p className="panel-hint">
            New templates start empty with an email-safe default stylesheet; add blocks by dragging
            from the palette below.
          </p>
        </div>
      )}

      <ul className="template-list">
        {filtered.map((template) => {
          const isSelected = template._id === selectedTemplateId;
          return (
            <li key={template._id}>
              <button
                type="button"
                className={`template-row${isSelected ? ' is-selected' : ''}`}
                onClick={() => onSelect(template._id)}
              >
                <span className="template-row-name">{template.name}</span>
                <span className="template-row-meta">
                  {template.status ?? 'DRAFT'} · {template.blocks.length} blocks ·{' '}
                  {template.metadata?.category ?? 'Uncategorized'}
                </span>
              </button>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="panel-hint">No templates match “{query}”.</li>
        )}
      </ul>
    </section>
  );
}
