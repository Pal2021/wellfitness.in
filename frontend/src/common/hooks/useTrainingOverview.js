import { useEffect, useState } from "react";
import {
  getDashboard,
  getActiveWorkout,
  getWorkoutHistory,
} from "../../services/apiClient";
import { trainingState } from "../utils/trainingState";
import { getActiveUserSplit } from "../../features/split/services/splitService";

const isToday = (value) =>
  value && new Date(value).toDateString() === new Date().toDateString();

async function recentSessions() {
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - ((since.getDay() + 6) % 7));
  const sessions = [];
  let page = 0;
  while (true) {
    const response = await getWorkoutHistory(page, 50);
    const batch = response.data?.data || [];
    sessions.push(
      ...batch.filter((session) => new Date(session.startTime) >= since),
    );
    if (
      !batch.length ||
      !response.data?.pagination?.hasNext ||
      new Date(batch.at(-1).startTime) < since
    )
      break;
    page += 1;
  }
  return sessions;
}
export default function useTrainingOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getDashboard(),
      getActiveWorkout(),
      getActiveUserSplit(),
      recentSessions(),
    ])
      .then(([dashboard, active, split, history]) => {
        if (cancelled) return;
        const summary = dashboard.data?.data || {};
        const currentSplit = split;
        const sessions = history;
        const weekday = new Date()
          .toLocaleDateString("en-US", { weekday: "short" })
          .toUpperCase();
        const day = currentSplit?.days?.find(
          (item) => item.dayOfWeek === weekday,
        );
        const plan = day
          ? {
              ...day,
              dayId: day.id,
              exerciseCount: day.exercises?.length,
              splitName: currentSplit.name,
            }
          : null;
        const activeWorkout = active.data?.data || null;
        const completedToday = sessions.some(
          (session) =>
            session.status === "COMPLETED" &&
            isToday(session.endTime || session.startTime),
        );
        setData({
          dashboard: summary,
          active: activeWorkout,
          split: currentSplit,
          plan,
          sessions,
          action: trainingState({
            active: activeWorkout,
            plan,
            completedToday,
            hasSplit: Boolean(currentSplit),
          }),
        });
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Your training could not load. Try again to see your current workout.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);
  return {
    data,
    error,
    loading: !data && !error,
    refresh: () => {
      setError("");
      setData(null);
      setRevision((value) => value + 1);
    },
  };
}
