import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { contrastText, projectShade, withAlpha } from '../lib/colors';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { LayoutMenu, SectionArranger, useEntityLayout } from '../components/SectionArranger';
import { EditableLabel } from '../components/EditableLabel';
import { Card, SectionTitle, Spinner, Btn, EmptyState, ErrorState, LoadError } from '../components/ui';
import type { Task } from '../api/types';
import { isValidId } from '../lib/routeParams';
import { EventList } from '../components/EventList';
import { ContactList } from '../components/ContactList';
import { LinkList } from '../components/LinkList';
import { TaskTable } from '../components/TaskTable';
import { CustomColumnManager } from '../components/CustomColumnManager';
import { EditProjectButton, NewProjectButton } from '../components/EntityButtons';
import { ProjectGrid } from '../components/ProjectGrid';
import { ProjectStatusPill } from '../components/ProjectStatusPill';
import { ExcelButton } from '../components/ExcelButton';
import { InlineNotes } from '../components/InlineNotes';
import {
  builtinPicker,
  customSectionEntries,
  useNonEmptyCustomSections,
  useRemoveCustomSection,
} from '../components/CustomSections';
import {
  arrangerConfig,
  AttentionSection,
  StatsSection,
  type SectionSpec,
} from '../components/SectionCatalog';
import {
  useAllTasks,
  useEventTypeOptions,
  useEntityColumns,
  useScopedColumns,
  useUndoablePatch,
} from '../hooks';

export function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  // `#/project/abc` parses to NaN. Answer it here rather than asking the server for /projects/NaN.
  const validId = isValidId(projectId);
  const eventTypes = useEventTypeOptions();
  const undoablePatch = useUndoablePatch();
  const [managingColumns, setManagingColumns] = useState(false);

  const { data: project, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.projects.get(projectId),
    enabled: validId,
  });
  const { data: artist } = useQuery({
    queryKey: ['artist', project?.artist_id],
    queryFn: () => api.artists.get(project!.artist_id),
    enabled: !!project,
  });
  // A Teilprojekt names its parent in the breadcrumb and the kicker. Same key as the parent's own
  // page query, so going up a level is served from the cache.
  const parentId = project?.parent_id ?? null;
  const { data: parentProject } = useQuery({
    queryKey: ['project', parentId],
    queryFn: () => api.projects.get(parentId!),
    enabled: parentId != null,
  });
  // A top-level project's Teilprojekte. A Teilprojekt has none — one level only — so it does not
  // ask, and its page offers no „Teilprojekte" section at all.
  const isTopLevel = !!project && project.parent_id == null;
  const { data: children = [] } = useQuery({
    queryKey: ['project', projectId, 'projects'],
    queryFn: () => api.projects.list({ parent_id: projectId }),
    enabled: validId && isTopLevel,
  });
  // `project_tree_id`: this project and its Teilprojekte. The Termine roll up the way an artist
  // page rolls up its projects' Termine, each Teilprojekt's own carrying its badge. For a
  // Teilprojekt the tree is the project itself.
  const { data: events = [] } = useQuery({
    queryKey: ['project', projectId, 'events'],
    queryFn: () => api.events.list({ project_tree_id: projectId }),
    enabled: validId,
  });
  const { data: contacts = [] } = useQuery({
    queryKey: ['project', projectId, 'contacts'],
    queryFn: () => api.contacts.list({ project_id: projectId }),
    enabled: validId,
  });
  const { data: links = [] } = useQuery({
    queryKey: ['project', projectId, 'links'],
    queryFn: () => api.links.list({ project_id: projectId }),
    enabled: validId,
  });
  // The tree again: „Braucht Aufmerksamkeit" rolls the Teilprojekte up, while the editable table
  // below keeps this project's own rows — the artist page's split between its roll-ups and its
  // „Allgemeine Aufgaben", one level down.
  const { data: treeTasks = [] } = useQuery({
    queryKey: ['project', projectId, 'tasks'],
    queryFn: () => api.tasks.list({ project_tree_id: projectId }),
    enabled: validId,
  });
  const tasks = useMemo(() => treeTasks.filter((t) => t.project_id === projectId), [treeTasks, projectId]);
  const columns = useScopedColumns({ scope: 'project', id: projectId }, validId);
  const { data: customSections = [] } = useQuery({
    queryKey: ['customSections', 'project', projectId],
    queryFn: () => api.customSections.list({ project_id: projectId }),
    enabled: validId,
  });
  // This project's own arrangement, falling back to the `project_layout` template (WP-25).
  const layout = useEntityLayout('project', project);
  // …and this page's own task-column visibility, falling back to `custom_columns.enabled` (WP-59).
  const entityColumns = useEntityColumns('project', project);
  const removeCustomSection = useRemoveCustomSection(customSections, layout);
  const nonEmptyCustom = useNonEmptyCustomSections(customSections);

  // „Fortschritt" counts finished work, and the list above is scope 'live' — the server has already
  // dropped whatever was done longer ago than ARCHIVE_AFTER_DAYS, so the percentage *fell* as the
  // project was completed (CCL-04). The editable table below stays on the live list.
  //
  // Teilprojekte count here too, and each one's own slice feeds its card's chips.
  const { tasks: allTasks } = useAllTasks();
  const statsTasks = useMemo(
    () => allTasks.filter((t) => t.project_id === projectId || t.project_parent_id === projectId),
    [allTasks, projectId],
  );
  const statsByChild = useMemo(() => {
    const m = new Map<number, Task[]>();
    for (const t of statsTasks) {
      if (t.project_id == null || t.project_id === projectId) continue;
      const arr = m.get(t.project_id);
      if (arr) arr.push(t);
      else m.set(t.project_id, [t]);
    }
    return m;
  }, [statsTasks, projectId]);

  // See ArtistPage: a settled error has isLoading === false and data === undefined, so the old
  // guard spun for ever on a stale link to a deleted project (PGS-05).
  if (!validId) {
    return <ErrorState title="Projekt nicht gefunden" hint="Diese Adresse enthält keine gültige Projekt-Nummer." />;
  }
  if (isLoading) return <Spinner />;
  if (isError || !project) {
    return (
      <LoadError
        error={error}
        notFound="Projekt nicht gefunden"
        failed="Projekt konnte nicht geladen werden."
        onRetry={() => void refetch()}
      />
    );
  }
  const artistColor = artist?.color ?? '#888888';
  const shade = projectShade(artistColor, project.color, project.id);

  // A filled section can't be binned (nonEmptyKeys). The computed Einblicke stay freely removable.
  const nonEmptyKeys = [
    ...nonEmptyCustom,
    ...(children.length > 0 ? ['projekte'] : []),
    ...(events.length > 0 ? ['termine'] : []),
    ...(contacts.length > 0 ? ['kontakte'] : []),
    ...(links.length > 0 ? ['links'] : []),
  ];

  // Spec order = default section order for fresh layouts. `kontakte` and `links` were one welded
  // section until WP-48 split them (docs/DECISIONS.md); the half defaults keep the pair sitting
  // side by side on fresh and template pages, while a stored layout finds `links` appended at the
  // bottom — the same arrival WP-36 gave the artist page's links.
  //
  // „Teilprojekte" leads the list like „Projekte" does on the artist page, but ships hidden: it
  // arrives through „+ Bereich" on the pages that want it, and every existing project page keeps
  // its arrangement (the WP-48 reasoning for opt-in sections). Only a top-level project has it.
  //
  // Once it holds a Teilprojekt it is mandatory instead: this section is the only way down to
  // them (the artist page cards top-level projects only), and a layout this page merely follows —
  // the project standard, or one saved from a page that never had the section — would otherwise
  // hide it as a default or a tombstone. Mandatory is what strips both on read.
  const projekteSpec: SectionSpec[] = isTopLevel
    ? [
        {
          key: 'projekte',
          labelKey: 'project.projekte',
          ...(children.length > 0
            ? { mandatory: true as const }
            : { group: 'eingabe' as const, defaultHidden: true }),
          node: (
            <>
              <SectionTitle
                right={
                  <NewProjectButton
                    artistId={project.artist_id}
                    artistColor={artistColor}
                    parentId={projectId}
                  />
                }
              >
                <EditableLabel k="project.projekte" />
              </SectionTitle>
              {children.length === 0 ? (
                <EmptyState>Noch keine Teilprojekte.</EmptyState>
              ) : (
                <ProjectGrid projects={children} artistColor={artistColor} tasksByProject={statsByChild} />
              )}
            </>
          ),
        },
      ]
    : [];
  const specs: SectionSpec[] = [
    ...projekteSpec,
    {
      key: 'termine',
      labelKey: 'project.termine',
      group: 'eingabe',
      node: (
        <EventList
          titleKey="project.termine"
          events={events}
          parent={{ project_id: projectId }}
          eventTypes={eventTypes}
          showProject
          ownProjectId={projectId}
        />
      ),
    },
    {
      key: 'kontakte',
      labelKey: 'project.kontakte',
      group: 'eingabe',
      defaultWidth: 'half',
      node: (
        <ContactList contacts={contacts} parent={{ project_id: projectId }} titleKey="project.kontakte" />
      ),
    },
    {
      key: 'links',
      labelKey: 'project.links',
      group: 'eingabe',
      defaultWidth: 'half',
      node: <LinkList links={links} parent={{ project_id: projectId }} titleKey="project.links" />,
    },
    {
      key: 'stats',
      labelKey: 'project.stats',
      group: 'einblicke',
      defaultHidden: true,
      node: <StatsSection labelKey="project.stats" tasks={statsTasks} />,
    },
    {
      key: 'aufmerksamkeit',
      labelKey: 'project.aufmerksamkeit',
      group: 'einblicke',
      defaultHidden: true,
      fullWidth: true,
      node: <AttentionSection labelKey="project.aufmerksamkeit" tasks={treeTasks} />,
    },
    {
      key: 'aufgaben',
      labelKey: 'project.aufgaben',
      mandatory: true,
      fullWidth: true,
      node: (
        <>
          <SectionTitle
            right={
              <div className="flex items-center gap-2">
                <ExcelButton params={{ project_id: projectId }} />
                <Btn variant="subtle" onClick={() => setManagingColumns(true)}>
                  ⚙ Spalten
                </Btn>
              </div>
            }
          >
            <EditableLabel k="project.aufgaben" />
          </SectionTitle>
          <TaskTable
            tasks={tasks}
            customColumns={columns}
            columnOverrides={entityColumns.overrides}
            parent={{ project_id: projectId }}
          />
        </>
      ),
    },
  ];
  const cfg = arrangerConfig(specs);
  const custom = customSectionEntries(customSections);
  const sections = { ...cfg.sections, ...custom.nodes };
  return (
    <div className="space-y-8">
      <Breadcrumbs
        trail={[
          { label: 'Übersicht', to: '/dashboard' },
          ...(artist ? [{ label: artist.name, to: `/artist/${artist.id}` }] : []),
          ...(parentProject
            ? [{ label: parentProject.code || parentProject.name, to: `/project/${parentProject.id}` }]
            : []),
          { label: project.code || project.name },
        ]}
      />

      <Card style={{ background: withAlpha(shade, 0.16) }}>
        <div className="h-1.5 rounded-t-2xl" style={{ background: shade }} />
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                <EditableLabel k={parentId != null ? 'project.teilkicker' : 'project.kicker'} />
                {artist ? ` · ${artist.name}` : ''}
                {parentProject ? ` · ${parentProject.name}` : ''}
              </div>
              <div className="mt-1 flex items-center gap-2">
                {project.code && (
                  <span
                    className="rounded-md px-2 py-0.5 text-sm font-bold"
                    style={{ background: shade, color: contrastText(shade) }}
                  >
                    {project.code}
                  </span>
                )}
                {project.status && <ProjectStatusPill status={project.status} />}
              </div>
              <h1 className="mt-2 text-2xl font-bold text-neutral-800">{project.name}</h1>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={`#/print/project/${projectId}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-100 px-3 py-1.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-200"
              >
                🖨 Ein-Pager (PDF)
              </a>
              <EditProjectButton project={project} artistColor={artistColor} />
            </div>
          </div>
          {/* The one general free-text field lives inside the header, not as a section — below
              the identity row, so it gets the card's full width for tables and images. */}
          <div className="mt-2 text-sm text-neutral-600">
            <InlineNotes
              images
              value={project.description}
              onSave={async (v) => {
                await undoablePatch({
                  res: api.projects,
                  row: project,
                  patch: { description: v },
                  label: 'Textänderung',
                });
              }}
            />
          </div>
        </div>
      </Card>

      <SectionArranger
        store={layout}
        sections={sections}
        labelKeys={cfg.labelKeys}
        titles={custom.titles}
        mandatoryKeys={cfg.mandatoryKeys}
        defaultHidden={cfg.defaultHidden}
        fullWidthKeys={cfg.fullWidthKeys}
        defaultWidths={cfg.defaultWidths}
        nonEmptyKeys={nonEmptyKeys}
        onRemoveCustom={removeCustomSection}
        addAction={builtinPicker(specs, { project_id: projectId })}
        layoutAction={({ full }) => (
          <LayoutMenu store={layout} full={full} labelKey="project.kicker" />
        )}
      />

      {managingColumns && (
        <CustomColumnManager
          columns={columns}
          owner={{ scope: 'project', id: projectId }}
          entityColumns={entityColumns}
          onClose={() => setManagingColumns(false)}
        />
      )}
    </div>
  );
}
