"use client";

import { use } from "react";
import { BoardProgram } from "./board-views";

export function BoardProgramPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <BoardProgram id={id} />;
}
