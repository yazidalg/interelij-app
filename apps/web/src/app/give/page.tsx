import { GiveData } from "./_components/give-data";
import { GiveHome } from "./_components/give-home";

export const metadata = { title: "Home · intereliJ" };

export default function GivePage() {
  return <GiveData>{(data, feed) => <GiveHome data={data} feed={feed} />}</GiveData>;
}
