"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "sound-of-the-city:saved-cities:v1";
const EMPTY: readonly string[] = Object.freeze([]);
let savedCityIds: readonly string[] = EMPTY;
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function readStorage(): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return EMPTY;
    return Object.freeze([...new Set(parsed.filter((id): id is string => typeof id === "string"))]);
  } catch {
    return EMPTY;
  }
}

function initialize() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  savedCityIds = readStorage();
}

function handleStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  savedCityIds = readStorage();
  notify();
}

function subscribe(listener: () => void) {
  initialize();
  listeners.add(listener);
  window.addEventListener("storage", handleStorage);
  listener();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

function getSnapshot() {
  initialize();
  return savedCityIds;
}

function getServerSnapshot() {
  return EMPTY;
}

function save(next: readonly string[]) {
  initialize();
  savedCityIds = Object.freeze([...new Set(next)]);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedCityIds));
  } catch {
    // The in-memory list still works when storage is unavailable or full.
  }
  notify();
}

export function toggleSavedCity(cityId: string) {
  const next = savedCityIds.includes(cityId)
    ? savedCityIds.filter((id) => id !== cityId)
    : [...savedCityIds, cityId];
  save(next);
}

export function moveSavedCity(cityId: string, offset: -1 | 1) {
  const index = savedCityIds.indexOf(cityId);
  const nextIndex = index + offset;
  if (index < 0 || nextIndex < 0 || nextIndex >= savedCityIds.length) return;
  const next = [...savedCityIds];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  save(next);
}

export function useSavedCities() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
