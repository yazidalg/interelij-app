import { GiveData } from "../_components/give-data";
import { GiveNews } from "../_components/give-pages";

export const metadata = { title: "News · intereliJ" };

export default function NewsPage() {
  return <GiveData>{(_, feed) => <GiveNews feed={feed} />}</GiveData>;
}
