import type { Train } from "./api";
import { storedList } from "./storedList";

const MAX_RECENT = 6;

const isTrain = (train: Partial<Train> | null) => typeof train?.number === "string" && typeof train.name === "string";
const lists = {
  saved: storedList<Train>("saved-trains", isTrain),
  recent: storedList<Train>("recent-trains", isTrain),
};

export const useTrainList = (name: keyof typeof lists) => lists[name].use();

const without = (list: Train[], number: string) => list.filter((train) => train.number !== number);

export function toggleSaved({ number, name }: Train) {
  const saved = lists.saved.read();
  const others = without(saved, number);
  lists.saved.write(others.length < saved.length ? others : [{ number, name }, ...others]);
}

export function rememberTrain({ number, name }: Train) {
  lists.recent.write([{ number, name }, ...without(lists.recent.read(), number)].slice(0, MAX_RECENT));
}
