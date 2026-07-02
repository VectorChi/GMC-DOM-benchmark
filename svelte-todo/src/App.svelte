<script>
  import { onDestroy, onMount, tick } from 'svelte';

  const PRIORITIES = ['Low', 'Medium', 'High'];

  function makeTask(id) {
    return { id, name: `Task ${id}`, priority: PRIORITIES[id % PRIORITIES.length] };
  }

  let tasks = [makeTask(1), makeTask(2), makeTask(3)];
  let name = '';
  let priority = 'Medium';
  let editingId = null;
  let editName = '';
  let editPriority = 'Medium';
  let nextId = 4;

  // Measures wall-clock time from a reassignment (Svelte's reactivity is
  // triggered by assignment) to the next painted frame. tick() resolves
  // once Svelte's compiled update function has run against the real DOM.
  function measureRender(mutate) {
    return new Promise((resolve) => {
      const start = performance.now();
      mutate();
      tick().then(() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve(performance.now() - start);
          });
        });
      });
    });
  }

  onMount(() => {
    window.benchmarkAPI = {
      renderTasks: (n) =>
        measureRender(() => {
          tasks = Array.from({ length: n }, (_, i) => makeTask(i + 1));
          nextId = n + 1;
        }),
      updateTasks: (n) =>
        measureRender(() => {
          tasks = tasks.map((t, i) =>
            i < n
              ? { ...t, name: `${t.name} (updated)`, priority: PRIORITIES[(PRIORITIES.indexOf(t.priority) + 1) % 3] }
              : t
          );
        }),
      deleteTasks: (n) =>
        measureRender(() => {
          tasks = tasks.slice(n);
        }),
      taskCount: () => document.querySelectorAll('li.task').length
    };
  });

  onDestroy(() => {
    delete window.benchmarkAPI;
  });

  function addTask() {
    if (!name.trim()) return;
    tasks = [...tasks, { id: nextId++, name: name.trim(), priority }];
    name = '';
    priority = 'Medium';
  }

  function startEdit(task) {
    editingId = task.id;
    editName = task.name;
    editPriority = task.priority;
  }

  function saveEdit(id) {
    tasks = tasks.map((t) => (t.id === id ? { ...t, name: editName.trim() || t.name, priority: editPriority } : t));
    editingId = null;
  }

  function deleteTask(id) {
    tasks = tasks.filter((t) => t.id !== id);
  }
</script>

<div class="app">
  <h1>Svelte To-Do</h1>
  <p class="subtitle">Reactivity compiled at build time; updates patch the real DOM directly, no virtual DOM.</p>

  <form class="add-form" on:submit|preventDefault={addTask}>
    <input type="text" placeholder="Task name" bind:value={name} />
    <select bind:value={priority}>
      {#each PRIORITIES as p}
        <option value={p}>{p}</option>
      {/each}
    </select>
    <button type="submit" class="primary">Add</button>
  </form>

  <p class="count">{tasks.length} task{tasks.length === 1 ? '' : 's'}</p>

  {#if tasks.length === 0}
    <p class="empty">No tasks yet.</p>
  {:else}
    <ul class="task-list">
      {#each tasks as task (task.id)}
        <li class="task">
          {#if editingId === task.id}
            <input type="text" bind:value={editName} class="task-name" />
            <select bind:value={editPriority}>
              {#each PRIORITIES as p}
                <option value={p}>{p}</option>
              {/each}
            </select>
            <div class="task-actions">
              <button on:click={() => saveEdit(task.id)}>Save</button>
              <button on:click={() => (editingId = null)}>Cancel</button>
            </div>
          {:else}
            <span class="task-name">{task.name}</span>
            <span class="badge {task.priority}">{task.priority}</span>
            <div class="task-actions">
              <button on:click={() => startEdit(task)}>Edit</button>
              <button on:click={() => deleteTask(task.id)}>Delete</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
