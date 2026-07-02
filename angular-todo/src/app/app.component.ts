import { CommonModule } from '@angular/common';
import { ApplicationRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

export type Priority = 'Low' | 'Medium' | 'High';

export interface Task {
  id: number;
  name: string;
  priority: Priority;
}

const PRIORITIES: Priority[] = ['Low', 'Medium', 'High'];

function makeTask(id: number): Task {
  return { id, name: `Task ${id}`, priority: PRIORITIES[id % PRIORITIES.length] };
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  priorities = PRIORITIES;
  tasks: Task[] = [makeTask(1), makeTask(2), makeTask(3)];
  name = '';
  priority: Priority = 'Medium';
  editingId: number | null = null;
  editName = '';
  editPriority: Priority = 'Medium';
  private nextId = 4;

  constructor(private zone: NgZone, private appRef: ApplicationRef) {}

  // Measures wall-clock time from a mutation to the next painted frame.
  // Angular's zone.js patches async APIs and triggers change detection
  // automatically; appRef.tick() forces a synchronous CD pass so the
  // measurement reflects Angular's actual reconciliation + DOM patch cost.
  private measureRender(mutate: () => void): Promise<number> {
    return new Promise((resolve) => {
      const start = performance.now();
      mutate();
      this.appRef.tick();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve(performance.now() - start);
        });
      });
    });
  }

  ngOnInit(): void {
    (window as any).benchmarkAPI = {
      renderTasks: (n: number) =>
        this.zone.run(() =>
          this.measureRender(() => {
            this.tasks = Array.from({ length: n }, (_, i) => makeTask(i + 1));
            this.nextId = n + 1;
          })
        ),
      updateTasks: (n: number) =>
        this.zone.run(() =>
          this.measureRender(() => {
            this.tasks = this.tasks.map((t, i) =>
              i < n
                ? {
                    ...t,
                    name: `${t.name} (updated)`,
                    priority: PRIORITIES[(PRIORITIES.indexOf(t.priority) + 1) % 3]
                  }
                : t
            );
          })
        ),
      deleteTasks: (n: number) =>
        this.zone.run(() =>
          this.measureRender(() => {
            this.tasks = this.tasks.slice(n);
          })
        ),
      taskCount: () => document.querySelectorAll('li.task').length
    };
  }

  ngOnDestroy(): void {
    delete (window as any).benchmarkAPI;
  }

  addTask(): void {
    if (!this.name.trim()) return;
    this.tasks = [...this.tasks, { id: this.nextId++, name: this.name.trim(), priority: this.priority }];
    this.name = '';
    this.priority = 'Medium';
  }

  startEdit(task: Task): void {
    this.editingId = task.id;
    this.editName = task.name;
    this.editPriority = task.priority;
  }

  saveEdit(id: number): void {
    this.tasks = this.tasks.map((t) =>
      t.id === id ? { ...t, name: this.editName.trim() || t.name, priority: this.editPriority } : t
    );
    this.editingId = null;
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  deleteTask(id: number): void {
    this.tasks = this.tasks.filter((t) => t.id !== id);
  }

  trackById(_index: number, task: Task): number {
    return task.id;
  }
}
