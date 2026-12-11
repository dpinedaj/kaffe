import { useEffect, useState } from "react";
import { LEARNING_EVENT, loadLearning, saveLearning } from "../lib/learning";

/** Learning mode flag, kept in step across components (and tabs) while it is toggled. */
export function useLearningMode(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(loadLearning);
  useEffect(() => {
    const sync = () => setOn(loadLearning());
    window.addEventListener(LEARNING_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(LEARNING_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [on, saveLearning];
}
