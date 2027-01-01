"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createPersonalTodo,
  deleteCompletedPersonalTodos,
  deletePersonalTodo,
  importLegacyPersonalTodos,
  updatePersonalTodo,
  type LegacyPersonalTodo,
  type PersonalTodoItem,
} from "@/app/admin/(protected)/personal-todo-actions";

const LEGACY_STORAGE_KEY = "spa.personalTodo.v1";

function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message === "Sign in again to manage your personal to-do list.") {
    return error.message;
  }
  return fallback;
}

function readLegacyTodos(): LegacyPersonalTodo[] | null {
  const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length > 500) return null;
    const valid = parsed.every(
      (todo) =>
        todo &&
        typeof todo === "object" &&
        typeof todo.id === "string" &&
        typeof todo.text === "string" &&
        typeof todo.done === "boolean" &&
        typeof todo.createdAt === "number" &&
        Number.isFinite(todo.createdAt),
    );
    return valid ? (parsed as LegacyPersonalTodo[]) : null;
  } catch {
    return null;
  }
}

function removeLegacyTodos(): boolean {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function PersonalTodoPopup({ initialTodos }: { initialTodos: PersonalTodoItem[] }) {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [todos, setTodos] = useState(initialTodos);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => readLegacyTodos())
      .then((legacyTodos) => {
        if (!active) return;
        if (legacyTodos === null) {
          setError("The saved browser to-do list could not be imported. It remains saved in this browser.");
          return;
        }
        if (legacyTodos.length === 0) {
          removeLegacyTodos();
          return;
        }

        return importLegacyPersonalTodos(legacyTodos)
          .then((importedTodos) => {
            if (!active) return;
            setTodos((current) => {
              const currentIds = new Set(current.map((todo) => todo.id));
              return [...importedTodos.filter((todo) => !currentIds.has(todo.id)), ...current];
            });
            if (!removeLegacyTodos()) {
              setError("Your to-dos synced to your account, but the old browser copy could not be cleared.");
            }
          })
          .catch(() => {
            if (active) {
              setError("Could not sync saved to-dos to your account. The browser copy is still available.");
            }
          });
      })
      .catch(() => {
        if (active) setError("Could not access the saved browser to-do list.");
      });

    return () => {
      active = false;
    };
  }, []);

  function openPanel() {
    setOpen(true);
    setMinimized(false);
  }

  const remaining = useMemo(() => todos.filter((todo) => !todo.done).length, [todos]);

  async function addTodo() {
    const text = draft.trim();
    if (!text || pending) return;
    setPending(true);
    setError("");
    try {
      const todo = await createPersonalTodo(text);
      setTodos((current) => [todo, ...current]);
      setDraft("");
    } catch (actionError) {
      setError(actionErrorMessage(actionError, "Could not save your to-do. Please try again."));
    } finally {
      setPending(false);
    }
  }

  async function toggle(id: string) {
    const todo = todos.find((item) => item.id === id);
    if (!todo || pending) return;
    setPending(true);
    setError("");
    try {
      const updated = await updatePersonalTodo(id, !todo.done);
      setTodos((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, done: updated.done } : item)),
      );
    } catch (actionError) {
      setError(actionErrorMessage(actionError, "Could not update your to-do. Please try again."));
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await deletePersonalTodo(id);
      setTodos((current) => current.filter((todo) => todo.id !== id));
    } catch (actionError) {
      setError(actionErrorMessage(actionError, "Could not delete your to-do. Please try again."));
    } finally {
      setPending(false);
    }
  }

  async function clearCompleted() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await deleteCompletedPersonalTodos();
      setTodos((current) => current.filter((todo) => !todo.done));
    } catch (actionError) {
      setError(actionErrorMessage(actionError, "Could not clear completed to-dos. Please try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-white shadow-[0_20px_50px_rgba(6,18,50,0.18)]">
          <div className="flex items-center justify-between gap-3 border-b border-[#0f2458] bg-[#061232] px-4 py-3 text-white">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D4B77F]">Personal workspace</p>
              <h2 className="mt-0.5 font-serif text-lg leading-tight">My to-do list</h2>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setMinimized((value) => !value)} className="rounded-md px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white" aria-label={minimized ? "Expand to-do list" : "Minimize to-do list"} title={minimized ? "Expand" : "Minimize"}>{minimized ? "▢" : "–"}</button>
              <button type="button" onClick={() => setOpen(false)} className="rounded-md px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white" aria-label="Close to-do list" title="Close">×</button>
            </div>
          </div>
          {!minimized && (
            <div className="p-4">
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="personal-todo-input">Add a personal to-do</label>
                <input
                  id="personal-todo-input"
                  value={draft}
                  disabled={pending}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void addTodo();
                    }
                  }}
                  placeholder="Add a personal task..."
                  className="min-w-0 flex-1 rounded-lg border border-line bg-sand/40 px-3 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-gold-500 focus:outline-none"
                />
                <button type="button" onClick={() => void addTodo()} disabled={pending || !draft.trim()} className="rounded-lg bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50">Add</button>
              </div>
              {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
              <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-ink-faint">
                <span>{remaining} open · {todos.length} total</span>
                {todos.some((todo) => todo.done) && (
                  <button type="button" disabled={pending} onClick={() => void clearCompleted()} className="font-medium text-gold-700 hover:text-navy-900 disabled:opacity-50">Clear completed</button>
                )}
              </div>
              <div className="mt-3 max-h-72 overflow-y-auto pr-1">
                {todos.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line bg-sand/30 px-3 py-6 text-center text-xs text-ink-faint">Your personal to-do list is empty.</p>
                ) : (
                  <ul className="space-y-2">
                    {todos.map((todo) => (
                      <li key={todo.id} className="group flex items-start gap-3 rounded-lg border border-line bg-white px-3 py-2.5">
                        <input type="checkbox" checked={todo.done} disabled={pending} onChange={() => void toggle(todo.id)} className="mt-0.5 h-4 w-4 rounded border-line text-navy-900 focus:ring-gold-500 disabled:opacity-50" aria-label={todo.done ? "Mark as not done" : "Mark as done"} />
                        <span className={"min-w-0 flex-1 text-sm leading-5 " + (todo.done ? "text-ink-faint line-through" : "text-navy-900")}>{todo.text}</span>
                        <button type="button" disabled={pending} onClick={() => void remove(todo.id)} className="shrink-0 rounded px-1 text-ink-faint opacity-70 hover:bg-sand hover:text-red-700 hover:opacity-100 disabled:opacity-40" aria-label="Remove to-do" title="Remove">×</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="mt-3 text-[10px] text-ink-faint">Saved to your account. Available after you sign back in.</p>
            </div>
          )}
          {minimized && (
            <button type="button" onClick={() => setMinimized(false)} className="flex w-full items-center justify-between px-4 py-3 text-left text-xs text-ink-soft hover:bg-sand/50">
              <span>{remaining} open task{remaining === 1 ? "" : "s"}</span>
              <span className="font-medium text-gold-700">Expand</span>
            </button>
          )}
        </div>
      )}
      <button type="button" onClick={() => { if (open) { setOpen(false); } else { openPanel(); } }} className="inline-flex items-center gap-2 rounded-full border border-[#C7A66A]/60 bg-[#061232] px-4 py-3 text-sm font-medium text-white shadow-[0_10px_30px_rgba(6,18,50,0.28)] hover:bg-[#0b1f52]" aria-expanded={open}>
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#C7A66A] text-[11px] font-bold text-[#061232]">{remaining}</span>
        <span>My to-do list</span>
      </button>
    </div>
  );
}
