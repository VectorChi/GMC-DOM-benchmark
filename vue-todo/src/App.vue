<script setup>
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

const PRIORITIES = ['Low', 'Medium', 'High'];

function makeTask(id) {
  return { id, name: `Task ${id}`, priority: PRIORITIES[id % PRIORITIES.length] };
}

const tasks = reactive([makeTask(1), makeTask(2), makeTask(3)]);
const name = ref('');
const priority = ref('Medium');
const editingId = ref(null);
const editName = ref('');
const editPriority = ref('Medium');
let nextId = 4;

// Measures wall-clock time from a reactive mutation to the next painted
// frame. nextTick() resolves once Vue has flushed its DOM patch job queue,
// so this captures Vue's actual reactivity + patch cost.
function measureRender(mutate) {
  return new Promise((resolve) => {
    const start = performance.now();
    mutate();
    nextTick(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve(performance.now() - start);
        });
      });
    });
  });
}

onMounted(() => {
  window.benchmarkAPI = {
    renderTasks: (n) =>
      measureRender(() => {
        tasks.splice(0, tasks.length, ...Array.from({ length: n }, (_, i) => makeTask(i + 1)));
        nextId = n + 1;
      }),
    updateTasks: (n) =>
      measureRender(() => {
        for (let i = 0; i < n && i < tasks.length; i++) {
          tasks[i].name = `${tasks[i].name} (updated)`;
          tasks[i].priority = PRIORITIES[(PRIORITIES.indexOf(tasks[i].priority) + 1) % 3];
        }
      }),
    deleteTasks: (n) =>
      measureRender(() => {
        tasks.splice(0, n);
      }),
    taskCount: () => document.querySelectorAll('li.task').length
  };
});

onBeforeUnmount(() => {
  delete window.benchmarkAPI;
});

function addTask() {
  if (!name.value.trim()) return;
  tasks.push({ id: nextId++, name: name.value.trim(), priority: priority.value });
  name.value = '';
  priority.value = 'Medium';
}

function startEdit(task) {
  editingId.value = task.id;
  editName.value = task.name;
  editPriority.value = task.priority;
}

function saveEdit(task) {
  task.name = editName.value.trim() || task.name;
  task.priority = editPriority.value;
  editingId.value = null;
}

function deleteTask(id) {
  const idx = tasks.findIndex((t) => t.id === id);
  if (idx !== -1) tasks.splice(idx, 1);
}
</script>

<template>
  <div class="app">
    <h1>Vue To-Do</h1>
    <p class="subtitle">State managed with Vue's reactive system; DOM patched via the runtime template compiler.</p>

    <form class="add-form" @submit.prevent="addTask">
      <input type="text" placeholder="Task name" v-model="name" />
      <select v-model="priority">
        <option v-for="p in PRIORITIES" :key="p" :value="p">{{ p }}</option>
      </select>
      <button type="submit" class="primary">Add</button>
    </form>

    <p class="count">{{ tasks.length }} task{{ tasks.length === 1 ? '' : 's' }}</p>

    <p v-if="tasks.length === 0" class="empty">No tasks yet.</p>
    <ul class="task-list" v-else>
      <li class="task" v-for="task in tasks" :key="task.id">
        <template v-if="editingId === task.id">
          <input type="text" v-model="editName" class="task-name" />
          <select v-model="editPriority">
            <option v-for="p in PRIORITIES" :key="p" :value="p">{{ p }}</option>
          </select>
          <div class="task-actions">
            <button @click="saveEdit(task)">Save</button>
            <button @click="editingId = null">Cancel</button>
          </div>
        </template>
        <template v-else>
          <span class="task-name">{{ task.name }}</span>
          <span class="badge" :class="task.priority">{{ task.priority }}</span>
          <div class="task-actions">
            <button @click="startEdit(task)">Edit</button>
            <button @click="deleteTask(task.id)">Delete</button>
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>
