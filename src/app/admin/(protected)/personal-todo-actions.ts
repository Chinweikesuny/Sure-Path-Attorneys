"use server";

import { assertAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";

export type PersonalTodoItem = {
  id: string;
  text: string;
  done: boolean;
};

export type LegacyPersonalTodo = PersonalTodoItem & {
  createdAt: number;
};

async function requirePersonalTodoOwner() {
  const current = await assertAdmin();
  if (!current) throw new Error("Sign in again to manage your personal to-do list.");
  return current.admin.id;
}

export async function createPersonalTodo(text: string): Promise<PersonalTodoItem> {
  const adminUserId = await requirePersonalTodoOwner();
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Enter a to-do item before adding it.");
  }

  return db.personalTodo.create({
    data: { adminUserId, text: text.trim() },
    select: { id: true, text: true, done: true },
  });
}

export async function importLegacyPersonalTodos(
  todos: LegacyPersonalTodo[],
): Promise<PersonalTodoItem[]> {
  const adminUserId = await requirePersonalTodoOwner();
  if (!Array.isArray(todos) || todos.length > 500) {
    throw new Error("The saved browser to-do list could not be imported.");
  }

  const data = todos.map((todo) => {
    if (
      !todo ||
      typeof todo.id !== "string" ||
      !todo.id.trim() ||
      typeof todo.text !== "string" ||
      !todo.text.trim() ||
      typeof todo.done !== "boolean" ||
      typeof todo.createdAt !== "number" ||
      !Number.isFinite(todo.createdAt) ||
      Number.isNaN(new Date(todo.createdAt).getTime())
    ) {
      throw new Error("The saved browser to-do list could not be imported.");
    }

    const createdAt = new Date(todo.createdAt);
    return {
      id: todo.id,
      adminUserId,
      text: todo.text.trim(),
      done: todo.done,
      createdAt,
      updatedAt: createdAt,
    };
  });

  if (data.length === 0) return [];
  await db.personalTodo.createMany({ data, skipDuplicates: true });
  return db.personalTodo.findMany({
    where: { adminUserId, id: { in: data.map((todo) => todo.id) } },
    orderBy: { createdAt: "desc" },
    select: { id: true, text: true, done: true },
  });
}

export async function updatePersonalTodo(
  id: string,
  done: boolean,
): Promise<Pick<PersonalTodoItem, "id" | "done">> {
  const adminUserId = await requirePersonalTodoOwner();
  if (typeof id !== "string" || !id || typeof done !== "boolean") {
    throw new Error("The to-do update is invalid.");
  }

  const result = await db.personalTodo.updateMany({
    where: { id, adminUserId },
    data: { done },
  });
  if (result.count !== 1) throw new Error("That to-do item was not found.");
  return { id, done };
}

export async function deletePersonalTodo(id: string): Promise<void> {
  const adminUserId = await requirePersonalTodoOwner();
  if (typeof id !== "string" || !id) throw new Error("A to-do item is required.");

  const result = await db.personalTodo.deleteMany({ where: { id, adminUserId } });
  if (result.count !== 1) throw new Error("That to-do item was not found.");
}

export async function deleteCompletedPersonalTodos(): Promise<void> {
  const adminUserId = await requirePersonalTodoOwner();
  await db.personalTodo.deleteMany({ where: { adminUserId, done: true } });
}
