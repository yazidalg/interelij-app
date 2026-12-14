import { GiveData } from "../_components/give-data";
import { GiveExplore } from "../_components/give-pages";

export const metadata = { title: "Explore · intereliJ" };

export default function ExplorePage() {
  return <GiveData>{(data) => <GiveExplore data={data} />}</GiveData>;
}
