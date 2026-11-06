"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

// O painel (com o TipTap) só é baixado na primeira vez que uma tarefa é aberta.
const TaskDetailSheet = dynamic(
  () => import("./TaskDetailSheet").then((m) => m.TaskDetailSheet),
  { ssr: false },
);

const OpenTaskDetail = createContext<((taskId: string) => void) | null>(null);

/**
 * Um único painel de detalhe para o app todo: listas e quadros chamam
 * `useOpenTaskDetail()` para abrir uma tarefa nele.
 */
export function TaskDetailProvider({ children }: { children: ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [used, setUsed] = useState(false);
  const open = useCallback((id: string) => {
    setUsed(true);
    setTaskId(id);
  }, []);

  return (
    <OpenTaskDetail.Provider value={open}>
      {children}
      {used && (
        <TaskDetailSheet taskId={taskId} onClose={() => setTaskId(null)} />
      )}
    </OpenTaskDetail.Provider>
  );
}

/** Abre o detalhe da tarefa; null fora do `TaskDetailProvider`. */
export function useOpenTaskDetail(): ((taskId: string) => void) | null {
  return useContext(OpenTaskDetail);
}
