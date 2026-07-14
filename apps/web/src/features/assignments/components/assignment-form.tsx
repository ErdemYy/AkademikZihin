"use client";

import type { Database } from "@akademikzihin/shared-types";
import { useActionState } from "react";

import {
  Field,
  FormMessage,
  SelectInput,
  SubmitButton,
  Textarea,
  TextInput,
} from "@/components/ui/form-controls";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { utcToLocalInput } from "@/lib/date-time";
import { ASSIGNMENT_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/labels";

import { createAssignmentAction, updateAssignmentAction } from "../actions";

type Assignment = Database["public"]["Tables"]["assignments"]["Row"];
type Course = Pick<Database["public"]["Tables"]["courses"]["Row"], "id" | "name" | "code">;

export function AssignmentForm({
  assignment,
  courses,
}: {
  readonly assignment?: Assignment;
  readonly courses: Course[];
}) {
  const [state, action] = useActionState(
    assignment ? updateAssignmentAction : createAssignmentAction,
    INITIAL_ACTION_STATE,
  );
  return (
    <form action={action} className="form-grid">
      {assignment ? <input name="id" type="hidden" value={assignment.id} /> : null}
      <Field error={state.fieldErrors.title?.[0]} label="Başlık" name="title" required>
        <TextInput defaultValue={assignment?.title} name="title" required />
      </Field>
      <Field error={state.fieldErrors.course_id?.[0]} label="Ders" name="course_id">
        <SelectInput defaultValue={assignment?.course_id ?? ""} name="course_id">
          <option value="">Derse bağlı değil</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.code ? `${course.code} · ` : ""}
              {course.name}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors.due_at?.[0]} label="Teslim tarihi" name="due_at">
        <TextInput
          defaultValue={utcToLocalInput(assignment?.due_at ?? null)}
          name="due_at"
          type="datetime-local"
        />
      </Field>
      <Field error={state.fieldErrors.priority?.[0]} label="Öncelik" name="priority">
        <SelectInput defaultValue={assignment?.priority ?? "medium"} name="priority">
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field error={state.fieldErrors.status?.[0]} label="Durum" name="status">
        <SelectInput defaultValue={assignment?.status ?? "pending"} name="status">
          {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field
        error={state.fieldErrors.progress_percent?.[0]}
        label="İlerleme (%)"
        name="progress_percent"
      >
        <TextInput
          defaultValue={assignment?.progress_percent ?? 0}
          max="100"
          min="0"
          name="progress_percent"
          type="number"
        />
      </Field>
      <Field
        error={state.fieldErrors.estimated_minutes?.[0]}
        label="Tahmini süre (dakika)"
        name="estimated_minutes"
      >
        <TextInput
          defaultValue={assignment?.estimated_minutes ?? ""}
          min="0"
          name="estimated_minutes"
          type="number"
        />
      </Field>
      <Field
        error={state.fieldErrors.submission_url?.[0]}
        label="Teslim bağlantısı"
        name="submission_url"
      >
        <TextInput
          defaultValue={assignment?.submission_url ?? ""}
          name="submission_url"
          type="url"
        />
      </Field>
      <Field error={state.fieldErrors.description?.[0]} label="Açıklama" name="description">
        <Textarea defaultValue={assignment?.description ?? ""} name="description" rows={4} />
      </Field>
      <div className="form-actions">
        <SubmitButton>{assignment ? "Ödevi güncelle" : "Ödev ekle"}</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
