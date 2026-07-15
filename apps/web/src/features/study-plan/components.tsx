"use client";

import type { Database } from "@akademikzihin/shared-types";
import { useActionState } from "react";

import { Field, FormMessage, SubmitButton, TextInput } from "@/components/ui/form-controls";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";

import {
  createStudyPlanAction,
  moveStudyTaskAction,
  updateStudyPreferencesAction,
} from "./actions";

type Preferences = Database["public"]["Tables"]["study_preferences"]["Row"];

export function StudyPlanGenerator({ end, start }: { end: string; start: string }) {
  const [state, action] = useActionState(createStudyPlanAction, INITIAL_ACTION_STATE);
  return (
    <form action={action} className="form-grid">
      <Field error={state.fieldErrors.period_start?.[0]} label="Başlangıç" name="period_start">
        <TextInput defaultValue={start} min={start} name="period_start" required type="date" />
      </Field>
      <Field error={state.fieldErrors.period_end?.[0]} label="Bitiş" name="period_end">
        <TextInput defaultValue={end} min={start} name="period_end" required type="date" />
      </Field>
      <div className="form-actions">
        <SubmitButton>Plan oluştur</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function StudyPreferencesForm({ preferences }: { preferences: Preferences }) {
  const [state, action] = useActionState(updateStudyPreferencesAction, INITIAL_ACTION_STATE);
  const days = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
  return (
    <form action={action} className="form-grid">
      <Field label="Günlük maksimum dakika" name="daily_max_minutes">
        <TextInput
          defaultValue={preferences.daily_max_minutes}
          min={30}
          max={720}
          name="daily_max_minutes"
          type="number"
        />
      </Field>
      <Field label="Tercih edilen blok" name="preferred_block_minutes">
        <TextInput
          defaultValue={preferences.preferred_block_minutes}
          min={15}
          max={180}
          name="preferred_block_minutes"
          type="number"
        />
      </Field>
      <Field label="Kısa mola" name="short_break_minutes">
        <TextInput
          defaultValue={preferences.short_break_minutes}
          min={0}
          max={60}
          name="short_break_minutes"
          type="number"
        />
      </Field>
      <Field label="Uzun mola" name="long_break_minutes">
        <TextInput
          defaultValue={preferences.long_break_minutes}
          min={0}
          max={120}
          name="long_break_minutes"
          type="number"
        />
      </Field>
      <Field label="En erken başlangıç" name="earliest_start_time">
        <TextInput
          defaultValue={preferences.earliest_start_time.slice(0, 5)}
          name="earliest_start_time"
          type="time"
        />
      </Field>
      <Field label="En geç bitiş" name="latest_end_time">
        <TextInput
          defaultValue={preferences.latest_end_time.slice(0, 5)}
          name="latest_end_time"
          type="time"
        />
      </Field>
      <Field label="Minimum ara" name="minimum_gap_minutes">
        <TextInput
          defaultValue={preferences.minimum_gap_minutes}
          min={0}
          max={120}
          name="minimum_gap_minutes"
          type="number"
        />
      </Field>
      <fieldset>
        <legend>Tercih edilen günler</legend>
        <div className="checkbox-grid">
          {days.map((day, index) => (
            <label className="checkbox-field" key={day}>
              <input
                defaultChecked={preferences.preferred_days.includes(index)}
                name="preferred_days"
                type="checkbox"
                value={index}
              />
              {day}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="checkbox-field">
        <input
          defaultChecked={preferences.auto_reschedule_enabled}
          name="auto_reschedule_enabled"
          type="checkbox"
        />
        Tamamlanmayan görevler için yeniden planlama öner
      </label>
      <div className="form-actions">
        <SubmitButton>Tercihleri kaydet</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function StudyTaskMoveForm({
  end,
  start,
  taskId,
}: {
  end: string;
  start: string;
  taskId: string;
}) {
  const [state, action] = useActionState(moveStudyTaskAction, INITIAL_ACTION_STATE);
  const local = (value: string) => new Date(value).toISOString().slice(0, 16);
  return (
    <form action={action} className="form-grid">
      <input name="task_id" type="hidden" value={taskId} />
      <Field label="Yeni başlangıç" name="scheduled_start">
        <TextInput defaultValue={local(start)} name="scheduled_start" type="datetime-local" />
      </Field>
      <Field label="Yeni bitiş" name="scheduled_end">
        <TextInput defaultValue={local(end)} name="scheduled_end" type="datetime-local" />
      </Field>
      <div className="form-actions">
        <SubmitButton>Bloğu taşı</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
