import { BoardProgramPage } from "../../_components/board-program-page";

export const metadata = { title: "Program · Board · intereliJ" };

export default function Page({ params }: PageProps<"/board/programs/[id]">) {
  return <BoardProgramPage params={params} />;
}
