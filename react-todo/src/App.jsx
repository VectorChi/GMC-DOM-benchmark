import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const PRIORITIES = ['Low', 'Medium', 'High'];

function makeTask(id) {
  return {
    id,
    name: `Task ${id}`,
    priority: PRIORITIES[id % PRIORITIES.length]
  };
}

// Measures wall-clock time from a state mutation to the next painted frame.
// Using flushSync forces React to commit synchronously so the measurement
// captures React's actual DOM-patching cost, not just scheduling overhead.
function measureRender(action) {
  return new Promise((resolve) => {
    const start = performance.now();
    flushSync(action);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve(performance.now() - start);
      });
    });
  });
}

export default function App() {
  const [tasks, setTasks] = useState(() => [makeTask(1), makeTask(2), makeTask(3)]);
  const [name, setName] = useState('');
  const [priority, setPriority] = useState('Medium');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPriority, setEditPriority] = useState('Medium');
  const nextId = useRef(4);
  const setTasksRef = useRef(setTasks);
  setTasksRef.current = setTasks;

  // Expose a benchmarking surface for automated performance testing
  // (see /benchmark/run-benchmark.js). Not part of normal app UI.
  useEffect(() => {
    window.benchmarkAPI = {
      renderTasks: (n) =>
        measureRender(() => {
          const generated = Array.from({ length: n }, (_, i) => makeTask(i + 1));
          nextId.current = n + 1;
          setTasksRef.current(generated);
        }),
      updateTasks: (n) =>
        measureRender(() => {
          setTasksRef.current((prev) =>
            prev.map((t, i) =>
              i < n
                ? { ...t, name: `${t.name} (updated)`, priority: PRIORITIES[(PRIORITIES.indexOf(t.priority) + 1) % 3] }
                : t
            )
          );
        }),
      deleteTasks: (n) =>
        measureRender(() => {
          setTasksRef.current((prev) => prev.slice(n));
        }),
      taskCount: () => document.querySelectorAll('li.task').length
    };
    return () => {
      delete window.benchmarkAPI;
    };
  }, []);

  const addTask = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setTasks((prev) => [...prev, { id: nextId.current++, name: name.trim(), priority }]);
    setName('');
    setPriority('Medium');
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setEditName(task.name);
    setEditPriority(task.priority);
  };

  const saveEdit = (id) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, name: editName.trim() || t.name, priority: editPriority } : t))
    );
    setEditingId(null);
  };

  const deleteTask = (id) => setTasks((prev) => prev.filter((t) => t.id !== id));

  return (
    <div className="app">
      <h1>React To-Do</h1>
      <p className="subtitle">State managed with useState; DOM patched via React's virtual DOM diffing.</p>

      <form className="add-form" onSubmit={addTask}>
        <input
          type="text"
          placeholder="Task name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
        <button type="submit" className="primary">Add</button>
      </form>

      <p className="count">{tasks.length} task{tasks.length === 1 ? '' : 's'}</p>

      {tasks.length === 0 ? (
        <p className="empty">No tasks yet.</p>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <li className="task" key={task.id}>
              {editingId === task.id ? (
                <>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="task-name"
                  />
                  <select value={editPriority} onChange={(e) => setEditPriority(e.target.value)}>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <div className="task-actions">
                    <button onClick={() => saveEdit(task.id)}>Save</button>
                    <button onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <span className="task-name">{task.name}</span>
                  <span className={`badge ${task.priority}`}>{task.priority}</span>
                  <div className="task-actions">
                    <button onClick={() => startEdit(task)}>Edit</button>
                    <button onClick={() => deleteTask(task.id)}>Delete</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
