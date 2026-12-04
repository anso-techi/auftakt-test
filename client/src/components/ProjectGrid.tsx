import { Link } from 'react-router-dom';
import { api } from '../api/client';
import type { Project, Task } from '../api/types';
import { contrastText, projectShade } from '../lib/colors';
import { useListReorder, type DragReorder } from '../lib/dragReorder';
import { Markdown } from './Markdown';
import { Card, DragHandle } from './ui';
import { ProjectStatusPill } from './ProjectStatusPill';
import { TaskStatChips } from './TaskStatChips';

/**
 * The project cards, reorderable by dragging the ⠿ handle in a card's colour bar. Order is the
 * `sort_order` column, which the projects list already sorts by, so a drop is one batch request
 * and the server round-trip returns the list already in the new order.
 *
 * Shared by the artist page (its projects) and a top-level project page (its Teilprojekte), so
 * the two levels look and drag the same. `tasksByProject` is the caller's roll-up: on the artist
 * page a card counts its Teilprojekte' tasks too.
 */
export function ProjectGrid({
  projects,
  artistColor,
  tasksByProject,
}: {
  projects: Project[];
  artistColor: string;
  tasksByProject: Map<number, Task[]>;
}) {
  const drag = useListReorder(projects, api.projects.reorder);
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((p) => (
        <ProjectCard
          key={p.id}
          project={p}
          artistColor={artistColor}
          drag={drag}
          tasks={tasksByProject.get(p.id) ?? []}
        />
      ))}
    </div>
  );
}

function ProjectCard({
  project,
  artistColor,
  drag,
  tasks,
}: {
  project: Project;
  artistColor: string;
  drag: DragReorder;
  tasks: Task[];
}) {
  const shade = projectShade(artistColor, project.color, project.id);
  return (
    <Link
      to={`/project/${project.id}`}
      data-project-card={project.id}
      className={`group block rounded-2xl transition ${
        drag.isDropTarget(project.id) ? 'ring-2 ring-neutral-500' : ''
      } ${drag.isDragging(project.id) ? 'opacity-40' : ''}`}
      {...drag.itemProps(project.id)}
    >
      <Card className="overflow-hidden transition hover:shadow-md">
        <div className="flex items-center gap-2 px-4 py-2" style={{ background: shade }}>
          <DragHandle
            className="text-base"
            style={{ color: contrastText(shade) }}
            {...drag.handleProps(project.id)}
          />
          {project.code && (
            <span
              className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs font-bold"
              style={{ color: contrastText(shade) }}
            >
              {project.code}
            </span>
          )}
          {project.status && <ProjectStatusPill status={project.status} className="ml-auto" />}
        </div>
        <div className="p-4">
          <h3 className="font-semibold text-neutral-800">{project.name}</h3>
          {project.description && (
            // Render Markdown like the project page does; bound the preview height
            // (line-clamp doesn't clamp block-level Markdown output cleanly).
            <div className="mt-1 max-h-16 overflow-hidden text-sm text-neutral-500">
              {/* The whole card is a <Link>; render preview links as plain text so a Markdown
                  link in the description can't nest an <a> inside that outer anchor. */}
              <Markdown plainLinks>{project.description}</Markdown>
            </div>
          )}
          {/* Task insights for this project — the cross-project overview the FB asked for, per
              card. Empty projects show nothing (no zero-noise on a card with no tasks). */}
          {tasks.length > 0 && (
            <div className="mt-3 border-t border-neutral-100 pt-3">
              <TaskStatChips tasks={tasks} />
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}
