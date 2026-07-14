"use client";

import type { Database } from "@akademikzihin/shared-types";
import { useActionState } from "react";

import {
  Field,
  FormMessage,
  SelectInput,
  SubmitButton,
  TextInput,
} from "@/components/ui/form-controls";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { DAY_LABELS, SCHEDULE_TYPE_LABELS } from "@/lib/labels";

import { createScheduleAction, updateScheduleAction } from "../actions";

type Schedule = Database["public"]["Tables"]["course_schedules"]["Row"];
type Course = Pick<Database["public"]["Tables"]["courses"]["Row"], "id" | "name" | "code">;

export function ScheduleForm({
  courses,
  schedule,
}: {
  readonly courses: Course[];
  readonly schedule?: Schedule;
}) {
  const [state, action] = useActionState(
    schedule ? updateScheduleAction : createScheduleAction,
    INITIAL_ACTION_STATE,
  );
  return (
    <form action={action} className="form-grid">
      {schedule ? <input name="id" type="hidden" value={schedule.id} /> : null}
      <Field error={state.fieldErrors?.course_id?.[0]} label="Ders" name="course_id" required>
        <SelectInput defaultValue={schedule?.course_id ?? ""} name="course_id" required>
          <option disabled value="">
            Ders seçin
          </option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.code ? `${course.code} · ` : ""}
              {course.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors?.day_of_week?.[0]} label="Gün" name="day_of_week" required>
        <SelectInput defaultValue={schedule?.day_of_week ?? 1} name="day_of_week">
          {DAY_LABELS.map((label, value) => (
            <option key={label} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field
        error={state.fieldErrors?.start_time?.[0]}
        label="Başlangıç"
        name="start_time"
        required
      >
        <TextInput
          defaultValue={schedule?.start_time.slice(0, 5)}
          name="start_time"
          required
          type="time"
        />
      </Field>
      <Field error={state.fieldErrors?.end_time?.[0]} label="Bitiş" name="end_time" required>
        <TextInput
          defaultValue={schedule?.end_time.slice(0, 5)}
          name="end_time"
          required
          type="time"
        />
      </Field>
      <Field error={state.fieldErrors?.schedule_type?.[0]} label="Tür" name="schedule_type">
        <SelectInput defaultValue={schedule?.schedule_type ?? "lecture"} name="schedule_type">
          {Object.entries(SCHEDULE_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors?.location?.[0]} label="Konum / bağlantı" name="location">
        <TextInput defaultValue={schedule?.location ?? ""} name="location" />
      </Field>
      <Field
        error={state.fieldErrors?.start_date?.[0]}
        label="Başlangıç tarihi"
        name="start_date"
        required
      >
        <TextInput
          defaultValue={schedule?.start_date ?? new Date().toISOString().slice(0, 10)}
          name="start_date"
          required
          type="date"
        />
      </Field>
      <Field error={state.fieldErrors?.end_date?.[0]} label="Bitiş tarihi" name="end_date">
        <TextInput defaultValue={schedule?.end_date ?? ""} name="end_date" type="date" />
      </Field>
      <div className="form-actions">
        <SubmitButton>{schedule ? "Programı güncelle" : "Programa ekle"}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
