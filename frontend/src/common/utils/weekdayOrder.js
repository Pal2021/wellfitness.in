const weekdays = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

// Display a calendar week without mutating the server's training plan order.
export function orderWeekdays(days = []) {
  return [...days].sort((a, b) => {
    const first = weekdays.indexOf(a.dayOfWeek?.toUpperCase());
    const second = weekdays.indexOf(b.dayOfWeek?.toUpperCase());
    return (first < 0 ? 7 : first) - (second < 0 ? 7 : second) || (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  });
}
