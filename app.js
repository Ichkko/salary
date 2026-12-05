"use strict";

const $ = (id) => document.getElementById(id);
const weekdays = ["Да", "Мя", "Лх", "Пү", "Ба", "Бя", "Ня"];
const weekdayNames = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"];
const storageKey = "my-day-planner.v1";
const pages = ["home", "routine", "calendar", "salary"];
const overtimeThresholdMinutes = 7 * 60;

function dateKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [String(date.getFullYear()).padStart(4, "0"), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date();
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}

function shiftDay(key, amount) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

function shortDate(date) {
  return (date.getMonth() + 1) + "-р сарын " + date.getDate();
}

function fullDate(key) {
  const date = dateFromKey(key);
  return date.getFullYear() + " оны " + shortDate(date) + ", " + weekdayNames[date.getDay()];
}

function startOfWeek(key) {
  const weekday = dateFromKey(key).getDay();
  return shiftDay(key, -((weekday + 6) % 7));
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.habits) && Array.isArray(saved.events)) return saved;
  } catch (error) {
    $("storage-warning").hidden = false;
  }
  return { habits: [], events: [] };
}

const state = loadState();
let today = dateKey(new Date());
let homeDay = today;
let routineDay = today;
let agendaDay = today;
let month = dateFromKey(today);
let editingEvent = null;
let eventDay = today;
let eventTrigger = null;
let shiftCompletion = null;
let eventIsShift = false;

function saveState() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    $("storage-warning").hidden = true;
  } catch (error) {
    $("storage-warning").hidden = false;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(label, symbol, onClick) {
  const button = element("button", "icon-button item-action", symbol);
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", onClick);
  return button;
}

function eventsOn(key) {
  return state.events.filter((event) => event.day === key).sort(byTime);
}

function byTime(first, second) {
  return (first.time || "99:99").localeCompare(second.time || "99:99");
}

function habitsOn(key) {
  return state.habits.filter((habit) => habit.created <= key && (!habit.ended || key < habit.ended));
}

function doneCount(habits, key) {
  return habits.filter((habit) => habit.done.includes(key)).length;
}

function dayButton(key, selected, className) {
  const button = element("button", className);
  button.type = "button";
  button.dataset.date = key;
  const count = eventsOn(key).length;
  button.classList.toggle("has-events", count > 0);
  button.setAttribute("aria-label", count ? fullDate(key) + ", " + count + " ажилтай" : fullDate(key));
  button.setAttribute("aria-pressed", String(key === selected));
  if (key === today) button.setAttribute("aria-current", "date");
  return button;
}

function replaceDays(container, children) {
  const focusedDate = container.contains(document.activeElement) ? document.activeElement.dataset.date : null;
  container.replaceChildren(...children);
  if (focusedDate) children.find((child) => child.dataset.date === focusedDate)?.focus();
}

function renderHome() {
  $("header-date").textContent = shortDate(dateFromKey(today));
  $("home-date").textContent = fullDate(homeDay);
  const habits = habitsOn(today);
  const completed = doneCount(habits, today);
  $("progress-caption").textContent = habits.length ? completed + " дадал биелсэн" : "Эхний дадлаа нэмээрэй.";
  $("progress-count").textContent = completed + "/" + habits.length;
  $("progress-meter").style.setProperty("--percent", (habits.length ? completed / habits.length * 100 : 0) + "%");

  const first = startOfWeek(homeDay);
  const from = dateFromKey(first);
  const to = dateFromKey(shiftDay(first, 6));
  $("week-range").textContent = from.getMonth() === to.getMonth()
    ? (from.getMonth() + 1) + "-р сарын " + from.getDate() + "–" + to.getDate()
    : shortDate(from) + " – " + shortDate(to);
  const buttons = weekdays.map((day, index) => {
    const key = shiftDay(first, index);
    const button = dayButton(key, homeDay, "week-day");
    button.append(element("span", "", day), element("strong", "", dateFromKey(key).getDate()), element("span", "day-dot"));
    button.addEventListener("click", () => {
      selectHomeDay(key);
    });
    return button;
  });
  replaceDays($("home-week"), buttons);
  $("home-schedule-title").textContent = homeDay === today ? "Өнөөдрийн хийх ажил" : "Тухайн өдрийн хийх ажил";
  renderEvents($("home-events"), eventsOn(homeDay));
  renderTaskProgress();
}

function selectHomeDay(key) {
  homeDay = key;
  renderHome();
}

$("week-prev").addEventListener("click", () => selectHomeDay(shiftDay(homeDay, -7)));
$("week-next").addEventListener("click", () => selectHomeDay(shiftDay(homeDay, 7)));
$("week-today").addEventListener("click", () => selectHomeDay(today));

function renderRoutine() {
  const habits = habitsOn(routineDay).sort(byTime);
  const canCheck = routineDay <= today;
  $("routine-picker").value = routineDay;
  $("routine-date").textContent = fullDate(routineDay);
  $("routine-progress").textContent = !canCheck ? "Тухайн өдөр болоход тэмдэглэнэ." :
    habits.length ? doneCount(habits, routineDay) + "/" + habits.length + " дадал биелсэн" : "Энэ өдөр идэвхтэй дадал алга.";
  const rows = habits.map((habit) => {
    const row = element("li", "list-item");
    const checkbox = element("input", "item-check");
    checkbox.type = "checkbox";
    checkbox.checked = canCheck && habit.done.includes(routineDay);
    checkbox.disabled = !canCheck;
    checkbox.setAttribute("aria-label", habit.title);
    const title = element("span", "item-label", habit.title);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) habit.done.push(routineDay);
      else habit.done = habit.done.filter((key) => key !== routineDay);
      saveState();
      $("routine-progress").textContent = doneCount(habits, routineDay) + "/" + habits.length + " дадал биелсэн";
      renderHome();
    });
    row.append(checkbox, title);
    if (habit.time) row.append(element("time", "item-time", habit.time));
    if (!habit.ended) {
      row.append(action(habit.title + " дадлыг зогсоох", "×", () => {
        habit.ended = today;
        saveState();
        renderRoutine();
        renderHome();
        $("habit-title").focus();
      }));
    }
    return row;
  });
  $("routine-list").replaceChildren(...rows);
}

function selectRoutineDay(key) {
  routineDay = key;
  renderRoutine();
}

$("routine-prev").addEventListener("click", () => selectRoutineDay(shiftDay(routineDay, -1)));
$("routine-next").addEventListener("click", () => selectRoutineDay(shiftDay(routineDay, 1)));
$("routine-today").addEventListener("click", () => selectRoutineDay(today));
$("routine-picker").addEventListener("change", (event) => {
  if (event.target.value && event.target.valueAsDate) selectRoutineDay(event.target.value);
  else event.target.value = routineDay;
});
$("routine-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("habit-title").value.trim();
  if (!title) {
    $("habit-title").focus();
    return;
  }
  state.habits.push({ title, time: $("habit-time").value, created: today, done: [] });
  saveState();
  event.currentTarget.reset();
  selectRoutineDay(today);
  renderHome();
  $("habit-title").focus();
});

function addStepField(step = { title: "", done: false }) {
  const row = element("div", "step-field");
  const input = element("input");
  input.maxLength = 100;
  input.placeholder = "Алхмын нэр";
  input.setAttribute("aria-label", "Алхмын нэр");
  input.value = step.title;
  input.dataset.done = String(step.done);
  row.append(input, action("Алхмыг хасах", "×", () => {
    const nearby = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    (nearby?.querySelector("input") || $("event-step-add")).focus();
  }));
  $("event-steps").append(row);
  return input;
}

function openEventForm(day, trigger, entry = null, addShift = false) {
  editingEvent = entry;
  eventDay = day;
  eventTrigger = trigger;
  eventIsShift = entry ? Boolean(entry.workShift) : addShift;
  $("event-form-date").textContent = fullDate(day);
  $("event-title").value = entry?.title ?? "";
  $("event-time").value = entry?.time ?? "";
  $("event-end").value = entry?.end ?? "";
  syncEventFormMode();
  $("event-convert").hidden = !entry;
  $("event-delete").hidden = !entry;
  $("event-steps").replaceChildren();
  (entry?.steps ?? []).forEach((step) => addStepField(step));
  $("event-dialog").showModal();
}

function syncEventFormMode() {
  const kind = eventIsShift ? "Ажлын ээлж" : "Төлөвлөгөө";
  $("event-form-title").textContent = kind + (editingEvent ? " засах" : " нэмэх");
  $("event-title-label").textContent = eventIsShift ? "Ээлжийн нэр" : "Хийх ажил";
  $("event-title").placeholder = eventIsShift ? "Жишээ нь өглөөний ээлж" : "Жишээ нь хичээл, хоол, дасгал";
  for (const id of ["event-time", "event-end"]) {
    $(id).required = eventIsShift;
    $(id).setCustomValidity("");
  }
  const checkedShift = editingEvent?.workShift && editingEvent.done;
  $("event-shift-note").hidden = !eventIsShift || checkedShift;
  $("event-recheck-note").hidden = !eventIsShift || !checkedShift;
  $("event-convert").textContent = eventIsShift ? "Төлөвлөгөө болгох" : "Ээлж болгох";
}

function workedEnd(entry) {
  if (entry.actualEnd) return entry.actualEnd;
  const total = minutesAt(entry.end) + (entry.extensionMinutes ?? 0);
  const hours = String(Math.floor(total / 60)).padStart(2, "0");
  const minutes = String(total % 60).padStart(2, "0");
  return hours + ":" + minutes;
}

function openShiftCompletion(entry, onConfirm) {
  shiftCompletion = { entry, onConfirm };
  $("shift-completion-schedule").textContent = entry.title + " · " + entry.time + "–" + entry.end;
  const end = workedEnd(entry);
  $("shift-completion-plan").hidden = !entry.workShift;
  $("shift-completion-kind").value = end === entry.end ? "scheduled" : end > entry.end ? "extended" : "early";
  $("shift-completion-end").value = end;
  syncShiftCompletionFields();
  $("shift-completion-dialog").showModal();
}

function syncShiftCompletionFields() {
  const kind = $("shift-completion-kind").value;
  const adjusted = kind === "extended" || kind === "early";
  $("shift-completion-end-field").hidden = !adjusted;
  $("shift-completion-end").required = adjusted;
  $("shift-completion-end").setCustomValidity("");
}

function taskCheckbox(className, title) {
  const label = element("label", className);
  const checkbox = element("input", "item-check");
  checkbox.type = "checkbox";
  label.append(checkbox, element("span", "task-name", title));
  return { label, checkbox };
}

function renderTaskProgress() {
  for (const [id, day] of [["home-schedule-progress", homeDay], ["agenda-count", agendaDay]]) {
    const entries = eventsOn(day);
    const complete = entries.filter((entry) => entry.done).length;
    const caption = entries.length === 0 ? "Товлосон ажил алга" :
      day > today ? "Тухайн өдөр болоход тэмдэглэнэ." : complete + "/" + entries.length + " ажил дууссан";
    if ($(id).textContent !== caption) $(id).textContent = caption;
  }
}

function renderEvents(container, entries) {
  const rows = entries.map((entry) => {
    const canCheck = entry.day <= today;
    const hasRange = Boolean(entry.time && entry.end);
    const row = element("li", "timeline-row");
    const time = element("div", "timeline-time", entry.time || "Цаггүй");
    const card = element("div", "task-card");
    const heading = element("div", "task-heading");
    const task = taskCheckbox("task-toggle", entry.title);
    const edit = action(entry.title + " засах", "✎", () => openEventForm(entry.day, edit, entry));
    heading.append(task.label, edit);
    card.append(heading);
    if (entry.end) card.append(element("p", "task-range", entry.time + "–" + entry.end));
    const actualTime = element("p", "task-range");
    const salaryLink = element("a", "shift-link", "Ажлын ээлж ↗");
    if (hasRange) {
      const actualRange = element("span");
      const editTime = element("button", "shift-link shift-actual", "Засах");
      editTime.type = "button";
      editTime.setAttribute("aria-label", entry.title + " ажилласан цагийг засах");
      editTime.addEventListener("click", () => openShiftCompletion(entry, () => {
        updateCompletion();
        if (!entry.workShift) task.checkbox.focus();
      }));
      actualTime.append(actualRange, editTime);
      salaryLink.href = "#salary";
      salaryLink.setAttribute("aria-label", entry.title + " ээлжийн цалин тооцох");
      salaryLink.addEventListener("click", () => {
        const { start, end } = salaryMonth(entry.day);
        $("salary-start").value = start;
        $("salary-end").value = end;
        $("salary-from-calendar").checked = true;
        calculateSalary();
      });
      card.append(actualTime, salaryLink);
    }

    const steps = entry.steps ?? [];
    const stepList = element("ul", "task-steps");
    const stepChecks = steps.map((step) => {
      const item = element("li");
      const control = taskCheckbox("step-toggle", step.title);
      control.checkbox.addEventListener("change", () => {
        step.done = control.checkbox.checked;
        if (!entry.workShift) entry.done = steps.every((item) => item.done);
        updateCompletion();
      });
      item.append(control.label);
      stepList.append(item);
      return control.checkbox;
    });
    const stepProgress = element("p", "step-progress");
    if (steps.length) card.append(stepProgress, stepList);

    function syncCheckboxes() {
      const completed = canCheck ? steps.filter((step) => step.done).length : 0;
      const checked = canCheck && Boolean(entry.done);
      task.checkbox.checked = checked;
      task.checkbox.disabled = !canCheck;
      task.checkbox.indeterminate = !entry.workShift && completed > 0 && completed < steps.length;
      row.classList.toggle("task-complete", checked);
      row.classList.toggle("work-shift", Boolean(entry.workShift));
      stepChecks.forEach((checkbox, index) => {
        checkbox.checked = canCheck && Boolean(steps[index].done);
        checkbox.disabled = !canCheck;
      });
      stepProgress.textContent = completed + "/" + steps.length + " алхам";
      if (hasRange) {
        salaryLink.hidden = !entry.workShift;
        actualTime.hidden = !entry.workShift || !checked;
        if (!actualTime.hidden) actualTime.firstElementChild.textContent = "Ажилласан " + entry.time + "–" + workedEnd(entry);
      }
    }

    function updateCompletion() {
      syncCheckboxes();
      saveState();
      renderTaskProgress();
      if ($("salary-from-calendar").checked) calculateSalary();
      if (container === $("home-events")) renderEvents($("agenda-list"), eventsOn(agendaDay));
      else renderEvents($("home-events"), eventsOn(homeDay));
    }

    function setChecked(checked) {
      entry.done = checked;
      steps.forEach((step) => { step.done = checked; });
      updateCompletion();
    }

    task.checkbox.addEventListener("change", () => {
      if (entry.workShift && hasRange && task.checkbox.checked) {
        syncCheckboxes();
        openShiftCompletion(entry, () => setChecked(true));
      } else {
        setChecked(task.checkbox.checked);
      }
    });
    syncCheckboxes();
    row.append(time, card);
    return row;
  });
  container.replaceChildren(...rows);
}

function selectAgendaDay(key) {
  agendaDay = key;
  month = dateFromKey(key);
  renderCalendar();
}

function renderCalendar() {
  $("calendar-month").textContent = month.getFullYear() + " он · " + (month.getMonth() + 1) + "-р сар";
  const first = new Date(month);
  first.setDate(1);
  const start = startOfWeek(dateKey(first));
  const labels = weekdays.map((day) => element("span", "calendar-weekday", day));
  const buttons = Array.from({ length: 42 }, (_, index) => {
    const key = shiftDay(start, index);
    const date = dateFromKey(key);
    const button = dayButton(key, agendaDay, "month-day");
    button.classList.toggle("outside", date.getMonth() !== month.getMonth());
    button.append(element("span", "", date.getDate()), element("span", "day-dot"));
    button.addEventListener("click", () => selectAgendaDay(key));
    return button;
  });
  replaceDays($("month-days"), [...labels, ...buttons]);

  $("agenda-date").textContent = fullDate(agendaDay);
  renderEvents($("agenda-list"), eventsOn(agendaDay));
  renderTaskProgress();
}

function shiftMonth(amount) {
  const next = new Date(month);
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + amount);
  const lastDay = new Date(next);
  lastDay.setMonth(lastDay.getMonth() + 1, 0);
  next.setDate(Math.min(day, lastDay.getDate()));
  selectAgendaDay(dateKey(next));
}

$("calendar-prev").addEventListener("click", () => shiftMonth(-1));
$("calendar-next").addEventListener("click", () => shiftMonth(1));
$("calendar-today").addEventListener("click", () => selectAgendaDay(today));
$("event-cancel").addEventListener("click", () => $("event-dialog").close());
$("event-step-add").addEventListener("click", () => addStepField().focus());
$("event-convert").addEventListener("click", () => {
  eventIsShift = !eventIsShift;
  syncEventFormMode();
});

function normalizeEventTime(field, allowMidnight = false) {
  let value = field.value.trim();
  if (!value) {
    if (field.required) {
      field.setCustomValidity("Цагаа оруулна уу.");
      return null;
    }
    field.value = "";
    return "";
  }
  if (/^\d{3,4}$/.test(value)) value = value.slice(0, -2) + ":" + value.slice(-2);
  const match = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(value);
  const hours = Number(match?.[1]);
  const minutes = Number(match?.[2] ?? 0);
  const midnight = allowMidnight && hours === 24 && minutes === 0;
  if (!match || (hours > 23 && !midnight) || minutes > 59) {
    field.setCustomValidity("Цагаа 24 цагийн хэлбэрээр оруулна уу. Жишээ нь 09:00 эсвэл 1730.");
    return null;
  }
  field.value = match[1].padStart(2, "0") + ":" + (match[2] ?? "00").padStart(2, "0");
  return field.value;
}

for (const id of ["event-time", "event-end"]) {
  const field = $(id);
  field.addEventListener("input", () => {
    field.setCustomValidity("");
    $("event-end").setCustomValidity("");
  });
  field.addEventListener("blur", () => normalizeEventTime(field));
}
$("shift-completion-cancel").addEventListener("click", () => $("shift-completion-dialog").close());
$("shift-completion-dialog").addEventListener("close", () => {
  if (!$("shift-completion-dialog").open) shiftCompletion = null;
});
$("shift-completion-kind").addEventListener("change", syncShiftCompletionFields);
$("shift-completion-end").addEventListener("input", (event) => event.target.setCustomValidity(""));
$("shift-completion-end").addEventListener("blur", (event) => normalizeEventTime(event.target, true));

$("shift-completion-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!shiftCompletion) return;
  const { entry, onConfirm } = shiftCompletion;
  if (entry.day > today) return;
  const kind = $("shift-completion-kind").value;
  if (kind === "plan") {
    entry.workShift = false;
    delete entry.actualEnd;
    delete entry.extensionMinutes;
    $("shift-completion-dialog").close();
    onConfirm();
    return;
  }
  const field = $("shift-completion-end");
  const actualEnd = kind === "scheduled" ? entry.end : normalizeEventTime(field, true);
  if (actualEnd === null) {
    field.reportValidity();
    return;
  }
  const valid = actualEnd > entry.time && (kind === "scheduled" ||
    (kind === "extended" && actualEnd > entry.end) ||
    (kind === "early" && actualEnd < entry.end));
  if (!valid) {
    field.setCustomValidity(kind === "extended"
      ? "Тарсан цаг хуваарьт дуусах цагаас хойш байна."
      : "Тарсан цаг ээлжийн эхлэх, дуусах цагийн хооронд байна.");
    field.reportValidity();
    return;
  }
  entry.workShift = true;
  entry.actualEnd = actualEnd;
  delete entry.extensionMinutes;
  $("shift-completion-dialog").close();
  onConfirm();
});

function saveEventsAndClose() {
  saveState();
  $("event-dialog").close();
  renderCalendar();
  renderHome();
  calculateSalary();
  const fallback = $("home").hidden
    ? $(eventIsShift ? "agenda-shift-add" : "agenda-add")
    : $(eventIsShift ? "home-shift-add" : "home-schedule-add");
  (eventTrigger?.isConnected ? eventTrigger : fallback).focus();
}

$("event-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("event-title").value.trim();
  if (!title) {
    $("event-title").focus();
    return;
  }
  const time = normalizeEventTime($("event-time"));
  const end = normalizeEventTime($("event-end"));
  if (time === null || end === null) {
    $(time === null ? "event-time" : "event-end").reportValidity();
    return;
  }
  const workShift = eventIsShift;
  if (end && (!time || end <= time)) {
    $("event-end").setCustomValidity("Дуусах цаг эхлэх цагаас хойш байх ёстой.");
    $("event-end").reportValidity();
    return;
  }
  const steps = [...$("event-steps").querySelectorAll("input")]
    .map((input) => ({ title: input.value.trim(), done: input.dataset.done === "true" }))
    .filter((step) => step.title);
  const sameShift = workShift && editingEvent?.workShift && editingEvent.time === time && editingEvent.end === end;
  const wasDone = Boolean(editingEvent?.done);
  let done = steps.length ? steps.every((step) => step.done) : wasDone;
  if (workShift) done = Boolean(sameShift && wasDone);
  else if (editingEvent?.workShift) done = wasDone;
  const fields = { title, time, end, steps, done, workShift };
  if (editingEvent) {
    if (!sameShift) {
      delete editingEvent.actualEnd;
      delete editingEvent.extensionMinutes;
    }
    Object.assign(editingEvent, fields);
  } else state.events.push({ ...fields, day: eventDay });
  saveEventsAndClose();
});
$("event-delete").addEventListener("click", () => {
  state.events = state.events.filter((entry) => entry !== editingEvent);
  saveEventsAndClose();
});

$("home-schedule-link").addEventListener("click", () => selectAgendaDay(homeDay));
$("home-schedule-add").addEventListener("click", (event) => openEventForm(homeDay, event.currentTarget));
$("agenda-add").addEventListener("click", (event) => openEventForm(agendaDay, event.currentTarget));
$("home-shift-add").addEventListener("click", (event) => openEventForm(homeDay, event.currentTarget, null, true));
$("agenda-shift-add").addEventListener("click", (event) => openEventForm(agendaDay, event.currentTarget, null, true));

function showPage() {
  const requestedPage = location.hash.slice(1);
  const page = pages.includes(requestedPage) ? requestedPage : "home";
  for (const id of pages) $(id).hidden = id !== page;
  document.querySelectorAll("[data-page]").forEach((link) => {
    if (link.dataset.page === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function refreshToday() {
  const next = dateKey(new Date());
  if (next === today) return;
  if (homeDay === today) homeDay = next;
  if (routineDay === today) routineDay = next;
  if (agendaDay === today) {
    agendaDay = next;
    month = dateFromKey(next);
  }
  today = next;
  renderHome();
  renderRoutine();
  renderCalendar();
  if ($("salary-from-calendar").checked) calculateSalary();
}

window.addEventListener("hashchange", () => {
  showPage();
  window.scrollTo(0, 0);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshToday();
});
window.setInterval(refreshToday, 30_000);

function numberValue(id) {
  return Math.max(0, Number($(id).value) || 0);
}

function formatMinutes(value) {
  const seconds = Math.round(value * 60);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours + " цаг " + minutes + " мин" + (seconds % 60 ? " " + seconds % 60 + " сек" : "");
}

function formatMoney(value) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " ₮";
}

function salaryMonth(day) {
  const monthStart = dateFromKey(day);
  monthStart.setDate(1);
  const monthEnd = new Date(monthStart);
  monthEnd.setMonth(monthEnd.getMonth() + 1, 0);
  return { start: dateKey(monthStart), end: dateKey(monthEnd) };
}

function minutesAt(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function splitDailyMinutes(scheduled, worked) {
  const overtimeStartsAt = Math.max(overtimeThresholdMinutes, scheduled);
  const overtime = Math.max(0, worked - overtimeStartsAt);
  return { regular: worked - overtime, overtime };
}

function durationInput(hoursId, minutesId) {
  const hours = $(hoursId);
  const minutes = $(minutesId);
  if (!hours.validity.valid || !minutes.validity.valid) return null;
  return Number(hours.value) * 60 + Number(minutes.value);
}

function manualSalaryHours() {
  const scheduled = durationInput("h", "m");
  const extension = durationInput("oh", "om");
  const worked = scheduled + extension;
  const invalid = scheduled === null || extension === null || worked > 24 * 60;
  const status = $("salary-manual-status");
  status.textContent = invalid ? "Цаг 0–24, минут 0–59 байна. Нийт хугацаа 24 цагаас хэтрэхгүй." : "";
  status.hidden = !invalid;
  return invalid ? null : splitDailyMinutes(scheduled, worked);
}

function calendarSalaryHours() {
  const first = $("salary-start").value;
  const last = $("salary-end").value;
  const status = $("salary-period-status");
  if (!first || !last || first > last) {
    status.textContent = "Тооцох хугацааны эхлэх, дуусах өдрийг зөв сонгоно уу.";
    return null;
  }

  const shiftsByDay = new Map();
  for (const event of state.events) {
    if (!event.workShift || !event.done || event.day > today) continue;
    if (event.day < first || event.day > last || !event.time || !event.end || event.end <= event.time) continue;
    if (!shiftsByDay.has(event.day)) shiftsByDay.set(event.day, []);
    const start = minutesAt(event.time);
    const end = minutesAt(event.end);
    shiftsByDay.get(event.day).push({ start, end, workedEnd: minutesAt(workedEnd(event)) });
  }

  let regular = 0;
  let overtime = 0;
  for (const shifts of shiftsByDay.values()) {
    let scheduled = 0;
    let worked = 0;
    let lastScheduledEnd = 0;
    let lastWorkedEnd = 0;
    for (const { start, end, workedEnd } of shifts.sort((a, b) => a.start - b.start)) {
      scheduled += Math.max(0, end - Math.max(start, lastScheduledEnd));
      worked += Math.max(0, workedEnd - Math.max(start, lastWorkedEnd));
      lastScheduledEnd = Math.max(lastScheduledEnd, end);
      lastWorkedEnd = Math.max(lastWorkedEnd, workedEnd);
    }
    const dayTotals = splitDailyMinutes(scheduled, worked);
    regular += dayTotals.regular;
    overtime += dayTotals.overtime;
  }
  status.textContent = shiftsByDay.size
    ? shiftsByDay.size + " өдрийн ээлжийг тооцлоо."
    : "Энэ хугацаанд хийсэн гэж чагталсан ажлын ээлж алга.";
  return { regular, overtime };
}

function calculateSalary() {
  const fromCalendar = $("salary-from-calendar").checked;
  $("salary-manual").hidden = fromCalendar;
  $("salary-manual-extension").hidden = fromCalendar;
  $("salary-period").hidden = !fromCalendar;
  const hours = fromCalendar ? calendarSalaryHours() : manualSalaryHours();
  const { regular, overtime } = hours ?? { regular: 0, overtime: 0 };
  const weighted = overtime * numberValue("k");
  const rate = numberValue("r");
  const values = {
    actual: formatMinutes(regular + overtime),
    "regular-time": formatMinutes(regular),
    "raw-extra": formatMinutes(overtime),
    extra: formatMinutes(weighted),
    total: formatMinutes(regular + weighted),
    basepay: formatMoney(regular * rate / 60),
    extrapay: formatMoney(weighted * rate / 60),
    pay: formatMoney((regular + weighted) * rate / 60),
  };
  for (const [id, value] of Object.entries(values)) $(id).textContent = hours ? value : "—";
}

const currentSalaryMonth = salaryMonth(today);
$("salary-start").defaultValue = currentSalaryMonth.start;
$("salary-end").defaultValue = currentSalaryMonth.end;
$("f").addEventListener("input", calculateSalary);
$("f").addEventListener("reset", () => setTimeout(calculateSalary, 0));
calculateSalary();
renderHome();
renderRoutine();
renderCalendar();
showPage();

function drawIcons() {
  const iconPaths = {
    home: "M3 11 12 4l9 7v9H14v-6h-4v6H3z",
    routine: "M4 12.5l2.5 2.5L11 9 M13 10h7 M13 15h7 M4 20h16 M4 5h16",
    calendar: "M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2 M7 3v5 M17 3v5 M3 10h18 M8 14h1 M12 14h1 M16 14h1 M8 17h1 M12 17h1",
    salary: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M8 8h8 M8 12h1 M12 12h1 M16 12h.1 M8 16h1 M12 16h1 M16 16h.1",
    clock: "M12 3a9 9 0 1 1-.01 18A9 9 0 0 1 12 3z M12 7v5l3 2",
  };
  document.querySelectorAll("[data-icon]").forEach((target) => {
    const canvas = element("canvas");
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    ctx.strokeStyle = "#4c467b";
    ctx.lineWidth = 1.65;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(new Path2D(iconPaths[target.dataset.icon]));
    target.append(canvas);
  });
}

drawIcons();

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("./sw.js").catch(console.error);
}
